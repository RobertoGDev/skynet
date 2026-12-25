'use client';

import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { calm, createStage, damp, Glide } from '../three/stage';
import { dressEndo, loadEndo } from '../three/endo';

// Holograma: solo se ven los contornos, como una radiografía
const hologram = (color, power) =>
    new THREE.ShaderMaterial({
        uniforms: { color: { value: new THREE.Color(color) }, power: { value: power }, time: { value: 0 } },
        vertexShader: 'varying vec3 n; varying vec3 v; varying float y; void main(){ vec4 p = modelViewMatrix * vec4(position,1.0); n = normalize(normalMatrix * normal); v = normalize(-p.xyz); y = p.y; gl_Position = projectionMatrix * p; }',
        fragmentShader: 'uniform vec3 color; uniform float power; uniform float time; varying vec3 n; varying vec3 v; varying float y; void main(){ float rim = pow(1.0 - abs(dot(normalize(n), normalize(v))), 2.2); float line = 0.8 + 0.2 * sin(y * 40.0 - time * 5.0); gl_FragColor = vec4(color * power * rim * line, rim * power); }',
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });

function buildBed(scene) {
    const steel = new THREE.MeshStandardMaterial({ color: '#2a3337', metalness: 0.9, roughness: 0.45 });
    const dark = new THREE.MeshStandardMaterial({ color: '#182125', metalness: 0.5, roughness: 0.6 });
    const ice = new THREE.MeshBasicMaterial({ color: new THREE.Color('#5bc0d0').multiplyScalar(1.4) });
    const red = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2e1c').multiplyScalar(1.5) });
    const add = (material, w, h, d, x, y, z) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
        m.position.set(x, y, z);
        scene.add(m);
        return m;
    };
    add(dark, 8.6, 0.5, 22, 0, -2.1, -9.2);
    add(steel, 7.4, 0.12, 21, 0, -1.8, -9.2);
    [-1, 1].forEach((side) => {
        add(steel, 0.5, 0.7, 22.4, side * 4.4, -1.95, -9.2);
        add(ice, 0.05, 0.06, 21, side * 4.1, -1.58, -9.2);
        for (let i = 0; i < 12; i++) add(i % 4 ? steel : red, 0.62, 0.16, 0.34, side * 4.4, -1.55, 0.6 - i * 1.8);
    });
    // Costillas donde descansa el cuerpo
    [-0.6, -4.2, -8.2, -11.2, -14.2, -16.6].forEach((z) => add(steel, 5.4, 0.34, 0.32, 0, -1.55, z));
    add(dark, 3, 5, 14, 0, -4.8, -9.2);
    const floor = new THREE.GridHelper(120, 80, '#2c6f7e', '#12272d');
    floor.position.y = -7.2;
    scene.add(floor);
}

// Brazo de grúa que sostiene la pieza
function buildCrane(scene) {
    const steel = new THREE.MeshStandardMaterial({ color: '#59656a', metalness: 1, roughness: 0.35 });
    const crane = new THREE.Group();
    const beam = new THREE.Mesh(new THREE.BoxGeometry(13, 0.5, 0.7), steel);
    beam.position.y = 9;
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 8), steel);
    const claw = new THREE.Group();
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.24, 0.42, 6), steel);
    claw.add(hub);
    for (let i = 0; i < 3; i++) {
        const finger = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.75, 0.14), steel);
        const a = (i / 3) * Math.PI * 2;
        finger.position.set(Math.cos(a) * 0.32, -0.45, Math.sin(a) * 0.32);
        finger.rotation.set(Math.sin(a) * 0.35, -a, -Math.cos(a) * 0.35);
        claw.add(finger);
    }
    crane.add(beam, cable, claw);
    scene.add(crane);
    return { crane, beam, cable, claw };
}

export default function Bed({ ref, model, steps, index, held, onPlace, finished, label }) {
    const host = useRef(null);
    const api = useRef(null);
    const latest = useRef(null);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        latest.current = { onPlace };
    });
    useImperativeHandle(ref, () => ({ place: () => api.current?.place(), eject: () => api.current?.eject(), sparks: (color) => api.current?.sparks(color) }), []);

    useEffect(() => {
        const node = host.current;
        const still = calm();
        let alive = true, ready = false;
        const body = new THREE.Group(); // tumbado: la cabeza hacia -Z y la cara hacia arriba
        body.rotation.x = -Math.PI / 2;
        const focus = { center: new THREE.Vector3(0, 0, -9), size: 20, dir: new THREE.Vector3(0.28, 1, 0.42) };
        const eye = new THREE.Vector3(10, 26, 14), look = focus.center.clone(), goal = new THREE.Vector3();
        const offset = new THREE.Vector3(), wish = new THREE.Vector3();
        const ghost = hologram('#5bc0d0', 0.42), socket = hologram('#7fe0ff', 1);
        const solid = new THREE.MeshStandardMaterial({ color: model.color, metalness: 1, roughness: model.id === 't600' ? 0.5 : 0.27 });
        const lift = new Glide(offset), sight = new Glide(eye), aim = new Glide(look), claw = new THREE.Vector3(0, 7, -9), hook = new Glide(claw), reach = new THREE.Vector3(), front3 = new THREE.Vector3(0, 7.9, -9);
        let parts = {}, carrying = false, dragging = false, placing = false, standing = 0, current = null, orbit = 0;
        const holder = new THREE.Group();
        body.add(holder);

        const N = 90;
        const sparkGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3).fill(999), 3));
        const sparkMat = new THREE.PointsMaterial({ size: 0.09, color: '#ffd9a0', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
        const speeds = Array.from({ length: N }, () => new THREE.Vector3());
        const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
        sparkPoints.frustumCulled = false;
        let sparkLife = 0;

        const stage = createStage(node, {
            fov: 34,
            onFrame(dt, t) {
                socket.uniforms.time.value = ghost.uniforms.time.value = t;
                socket.uniforms.power.value = 0.8 + Math.sin(t * 4) * 0.35;
                // Pieza en la grúa
                if (carrying) {
                    lift.to(wish, dragging ? 0.12 : placing ? 0.32 : 0.55, dt);
                    holder.position.copy(offset);
                    if (placing && offset.length() < focus.size * 0.012) {
                        placing = false;
                        carrying = false;
                        offset.set(0, 0, 0);
                        holder.position.set(0, 0, 0);
                        latest.current.onPlace();
                    }
                }
                const spot = body.localToWorld(goal.copy(current?.center ?? focus.center).add(carrying ? offset : wish.set(0, 0, 0).add(offset)));
                const top = carrying ? spot.y + focus.size * 0.4 : 7;
                hook.to(reach.set(spot.x, top, spot.z), dragging ? 0.14 : 0.45, dt);
                crane.claw.position.copy(claw);
                crane.claw.scale.setScalar(damp(crane.claw.scale.x, THREE.MathUtils.clamp(focus.size * 0.32, 0.35, 1.6), 5, dt));
                crane.beam.position.z = crane.claw.position.z;
                crane.cable.position.set(crane.claw.position.x, (9 + crane.claw.position.y) / 2, crane.claw.position.z);
                crane.cable.scale.y = Math.max(0.1, 9 - crane.claw.position.y);
                crane.crane.visible = !standing;

                if (sparkLife > 0) {
                    sparkLife -= dt;
                    const p = sparkGeo.attributes.position;
                    speeds.forEach((v, i) => {
                        v.y -= 14 * dt;
                        p.setXYZ(i, p.getX(i) + v.x * dt, p.getY(i) + v.y * dt, p.getZ(i) + v.z * dt);
                    });
                    p.needsUpdate = true;
                    sparkMat.opacity = Math.max(0, sparkLife);
                }
                // Al terminar, la unidad se levanta
                if (standing) {
                    standing = Math.min(1, standing + dt / 4.2);
                    const k = still ? 1 : standing * standing * (3 - 2 * standing);
                    body.rotation.x = (-Math.PI / 2) * (1 - k);
                    body.position.set(0, -1.6 * k, -9 * k);
                    orbit += still ? 0 : dt * 0.35 * k;
                    body.rotation.z = 0;
                    const far = 40 * Math.max(1, 0.8 / camera.aspect);
                    goal.set(Math.sin(orbit) * far, 10, -9 + Math.cos(orbit) * far);
                    front.intensity = 5 * k;
                    front.position.copy(eye);
                    aim.to(front3, 1.1, dt);
                } else {
                    // En pantallas altas y estrechas hace falta alejarse
                    const distance = Math.max(focus.size * 2.1, 3.4) * Math.max(1, 1.15 / camera.aspect);
                    goal.copy(focus.dir).normalize().multiplyScalar(distance).add(focus.center);
                    aim.to(focus.center, 0.9, dt);
                }
                sight.to(goal, still ? 0.03 : 1.1, dt);
                camera.position.copy(eye);
                camera.lookAt(look);
            }
        });
        if (!stage) {
            queueMicrotask(() => alive && setFailed(true));
            return () => {
                alive = false;
            };
        }
        const { scene, camera } = stage;
        scene.fog = new THREE.Fog('#040607', 45, 95);
        buildBed(scene);
        const crane = buildCrane(scene);
        const lamp = new THREE.SpotLight('#dff6ff', 2600, 80, 0.7, 0.7);
        lamp.position.set(-7, 26, -4);
        lamp.target.position.set(0, 0, -10);
        const rim = new THREE.DirectionalLight('#5bc0d0', 2.4);
        rim.position.set(12, 6, -22);
        const alert = new THREE.PointLight('#ff2e1c', 0, 30);
        alert.position.set(0, 6, -8);
        const front = new THREE.DirectionalLight('#e8f7ff', 0); // acompaña a la cámara al ponerse en pie
        front.target.position.set(0, 8, -9);
        scene.add(front, front.target, lamp, lamp.target, rim, alert, body, sparkPoints);

        const point = new THREE.Vector3(), plane = new THREE.Plane(), ray = new THREE.Raycaster(), mouse = new THREE.Vector2(), hit = new THREE.Vector3();
        const pointer = (e) => {
            const box = node.getBoundingClientRect();
            mouse.set(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1);
            ray.setFromCamera(mouse, camera);
            camera.getWorldDirection(point);
            plane.setFromNormalAndCoplanarPoint(point, focus.center);
            return ray.ray.intersectPlane(plane, hit) ? body.worldToLocal(hit).sub(current.center) : null;
        };
        const down = (e) => {
            if (!carrying || placing) return;
            dragging = true;
            node.setPointerCapture(e.pointerId);
            move(e);
        };
        const move = (e) => {
            if (!dragging) return;
            const at = pointer(e);
            if (at) wish.copy(at);
        };
        const up = () => {
            if (!dragging) return;
            dragging = false;
            if (wish.length() < Math.max(0.35, focus.size * 0.3)) handle.place();
        };
        node.addEventListener('pointerdown', down);
        node.addEventListener('pointermove', move);
        node.addEventListener('pointerup', up);
        node.addEventListener('pointercancel', up);

        const handle = {
            // Lleva la cámara al paso y enciende el hueco que toca
            show(step, done) {
                if (!ready) return;
                const box = new THREE.Box3();
                Object.entries(parts).forEach(([name, mesh]) => {
                    const mine = step?.parts.includes(name);
                    if (mesh.parent !== body) body.add(mesh);
                    mesh.material = done.has(name) ? mesh.userData.finish : mine ? socket : ghost;
                    mesh.renderOrder = done.has(name) ? 0 : 1;
                    if (mine) box.expandByObject(mesh);
                });
                while (holder.children.length) holder.remove(holder.children[0]);
                carrying = placing = false;
                offset.set(0, 0, 0);
                lift.stop();
                if (!step) return;
                const world = box.getCenter(new THREE.Vector3());
                focus.center.copy(world);
                focus.size = Math.max(0.55, box.getSize(new THREE.Vector3()).length() * 0.62);
                focus.dir.set(...step.view);
                current = { center: body.worldToLocal(world.clone()), step };
            },
            hold(good) {
                if (!ready || !current) return;
                while (holder.children.length) holder.remove(holder.children[0]);
                current.step.parts.forEach((name) => {
                    const copy = parts[name].clone();
                    copy.material = good ? parts[name].userData.finish : bad;
                    holder.add(copy);
                });
                // Entra por el lado del que mira la cámara
                const d = focus.size;
                offset.set(d * 1.6, 0, d * 2.4);
                lift.stop();
                wish.set(d * 0.55, d * 0.12, d * 0.45);
                carrying = true;
                placing = false;
            },
            place() {
                if (!carrying || placing) return;
                placing = true;
                wish.set(0, 0, 0);
            },
            eject() {
                while (holder.children.length) holder.remove(holder.children[0]);
                carrying = false;
                alert.intensity = 500;
                setTimeout(() => (alert.intensity = 0), 260);
            },
            sparks(color = '#ffd9a0') {
                if (still) return;
                sparkMat.color.set(color);
                sparkMat.size = Math.max(0.03, focus.size * 0.02);
                sparkLife = 1;
                const p = sparkGeo.attributes.position;
                speeds.forEach((v, i) => {
                    v.set(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).multiplyScalar(focus.size * 4);
                    p.setXYZ(i, focus.center.x, focus.center.y, focus.center.z);
                });
            },
            stand() {
                if (!standing) standing = 0.001;
            }
        };
        // Los componentes equivocados llegan con otro acabado
        const bad = new THREE.MeshStandardMaterial({ color: '#8a6a3c', metalness: 0.7, roughness: 0.6 });
        api.current = handle;

        const names = steps.flatMap((s) => s.parts);
        // El T-800 se monta con las piezas del usuario, si las ha importado
        loadEndo(names)
            .then((loaded) => (model.id === 't800' ? dressEndo(loaded).catch((error) => (console.error(error), loaded)) : loaded))
            .then((loaded) => {
                if (!alive) return;
                parts = loaded;
                Object.entries(parts).forEach(([name, mesh]) => {
                    if (name.startsWith('eye')) mesh.material.emissive.set(model.eye);
                    else if (mesh.material.name) mesh.material.side = THREE.DoubleSide; // acabado propio
                    else if (!['cpu', 'ram', 'cell'].includes(name)) {
                        mesh.material.dispose();
                        mesh.material = solid;
                    }
                    mesh.userData.finish = mesh.material;
                    body.add(mesh);
                });
                ready = true;
                node.dispatchEvent(new Event('ready'));
            })
            .catch(() => alive && setFailed(true));
        return () => {
            alive = false;
            api.current = null;
            node.removeEventListener('pointerdown', down);
            node.removeEventListener('pointermove', move);
            node.removeEventListener('pointerup', up);
            node.removeEventListener('pointercancel', up);
            Object.values(parts).forEach((m) => m.userData.finish?.dispose());
            [ghost, socket, solid, bad].forEach((m) => m.dispose());
            stage.dispose();
        };
    }, [model, steps]);

    // Paso actual: también cuando el modelo termina de cargar
    useEffect(() => {
        const node = host.current;
        const show = () => {
            api.current?.show(steps[index], new Set(steps.slice(0, index).flatMap((s) => s.parts)));
            if (finished) api.current?.stand();
        };
        show();
        node.addEventListener('ready', show);
        return () => node.removeEventListener('ready', show);
    }, [steps, index, finished]);

    // Si se elige una pieza antes de que cargue el modelo, la grúa la coge al terminar
    useEffect(() => {
        if (held === null) return;
        const node = host.current;
        const hold = () => api.current?.hold(held === 0);
        hold();
        node.addEventListener('ready', hold);
        return () => node.removeEventListener('ready', hold);
    }, [held]);

    return (
        <div ref={host} role="img" aria-label={label} style={{ position: 'absolute', inset: 0, touchAction: 'none', cursor: held === null ? 'default' : 'grab' }}>
            {failed ? <p style={{ padding: '2rem' }}>WebGL</p> : null}
        </div>
    );
}
