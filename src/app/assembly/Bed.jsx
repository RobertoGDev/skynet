'use client';

import { useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { calm, createStage, damp, Glide } from '../three/stage';
import { dressEndo, each, fetchParts, loadEndo } from '../three/endo';
import { IGNITION } from '../../lib/assembly/boot.js';
import { approach, lift as liftOf } from '../../lib/assembly/approach.js';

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

// Cable de la consola a la sien. Los pulsos de luz recorren la curva cuando pasan datos
function buildCable(scene, port) {
    const cable = new THREE.Group();
    const at = (x, y, z) => new THREE.Vector3(port.x + x, port.y + y, port.z + z);
    const curve = new THREE.CatmullRomCurve3([at(0, 0, 0), at(0.8, 0.12, 0.05), at(1.7, -0.2, 0.5), at(3.4, -0.6, 1.5), at(7, -0.2, 3.4), at(14, 1, 6)]);
    const skin = new THREE.MeshStandardMaterial({ color: '#20292d', metalness: 0.4, roughness: 0.5 });
    const chrome = new THREE.MeshStandardMaterial({ color: '#b4bfc3', metalness: 0.9, roughness: 0.3 });
    cable.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 90, 0.055, 10), skin));
    [[0.3, 0.13, chrome], [0.12, 0.2, skin]].forEach(([length, radius, material], i) => {
        const plug = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 18), material);
        plug.rotation.z = Math.PI / 2;
        plug.position.copy(at(i ? 0.34 : 0.15, i ? 0.05 : 0.02, 0));
        cable.add(plug);
    });
    const light = new THREE.MeshBasicMaterial({ color: new THREE.Color('#7fe0ff').multiplyScalar(2.2) });
    const beads = Array.from({ length: 7 }, () => {
        const bead = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), light);
        cable.add(bead);
        return bead;
    });
    scene.add(cable);
    return { cable, curve, beads };
}

const BEAM = 15;
const UP = new THREE.Vector3(0, 1, 0);
const HEADWARD = new THREE.Vector3(0, 0, -1);

// Grúa con una garra por pieza. Cada garra mide la pieza que lleva y cierra sus dos dedos
// justo donde tocan la superficie, así que se adapta a cualquier forma.
function buildCrane(scene) {
    const steel = new THREE.MeshStandardMaterial({ color: '#b4bfc3', metalness: 0.7, roughness: 0.42 });
    const pad = new THREE.MeshStandardMaterial({ color: '#c01c0c', metalness: 0.4, roughness: 0.6 });
    const crane = new THREE.Group();
    const beam = new THREE.Mesh(new THREE.BoxGeometry(16, 0.5, 0.7), steel);
    beam.position.y = BEAM;
    crane.add(beam);
    scene.add(crane);
    const bar = (material = steel, geo = new THREE.BoxGeometry(1, 1, 1)) => {
        const m = new THREE.Mesh(geo, material);
        crane.add(m);
        return m;
    };
    const way = new THREE.Vector3();
    const span = (mesh, a, b, thick) => {
        way.subVectors(b, a);
        mesh.position.addVectors(a, b).multiplyScalar(0.5);
        mesh.quaternion.setFromUnitVectors(UP, way.clone().normalize());
        mesh.scale.set(thick, way.length(), thick);
    };
    const claws = [0, 1].map(() => ({
        cable: bar(), hub: bar(steel, new THREE.CylinderGeometry(0.5, 0.36, 1, 8)),
        fingers: [-1, 1].map((side) => ({ side, arm: bar(), tip: bar(), pad: bar(pad), knuckle: bar(steel, new THREE.SphereGeometry(0.5, 14, 10)) })),
        grip: null, open: 1
    }));
    const root = new THREE.Vector3(), elbow = new THREE.Vector3(), touch = new THREE.Vector3(), top = new THREE.Vector3();
    const ray = new THREE.Raycaster(), axis = new THREE.Vector3(), start = new THREE.Vector3();

    return {
        crane,
        // Mide las piezas en su sitio: por dónde agarrarlas y a qué distancia está el metal
        grab(objects) {
            claws.forEach((claw, i) => {
                const object = objects[i];
                claw.grip = null;
                if (!object) return;
                const box = new THREE.Box3().setFromObject(object), size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
                axis.set(size.x <= size.z ? 1 : 0, 0, size.x <= size.z ? 0 : 1);
                const half = Math.min(size.x, size.z) / 2, long = Math.max(size.x, size.z);
                const s = THREE.MathUtils.clamp(size.length() * 0.3, 0.22, 1.3);
                // Prueba varias alturas y posiciones a lo largo de la pieza hasta dar con metal a ambos lados
                let best = null;
                for (const along of [0, 0.12, -0.12, 0.25, -0.25, 0.4, -0.4]) {
                    for (const height of [0, 0.2, -0.2]) {
                        const hits = [-1, 1].map((side) => {
                            start.copy(center).addScaledVector(axis, side * (half + 1));
                            start.y += height * size.y;
                            start[axis.x ? 'z' : 'x'] += along * long;
                            ray.set(start, axis.clone().multiplyScalar(-side));
                            const hit = ray.intersectObject(object, true)[0];
                            return hit ? half + 1 - hit.distance : null;
                        });
                        if (hits[0] === null || hits[1] === null) continue;
                        const spot = center.clone();
                        spot.y += height * size.y;
                        spot[axis.x ? 'z' : 'x'] += along * long;
                        best = { spot, reach: hits };
                        break;
                    }
                    if (best) break;
                }
                best ??= { spot: center.clone(), reach: [half, half] };
                claw.grip = { ...best, axis: axis.clone(), s, top: box.max.y + s * 0.75 };
                claw.open = 1;
            });
        },
        pose(offset, closed, raise, dt) {
            let z = 0, used = 0;
            claws.forEach((claw) => {
                const { grip } = claw, shown = Boolean(grip);
                [claw.cable, claw.hub, ...claw.fingers.flatMap((f) => [f.arm, f.tip, f.pad, f.knuckle])].forEach((m) => (m.visible = shown));
                if (!shown) return;
                claw.open = damp(claw.open, closed ? 0 : 1, 9, dt);
                const { s } = grip;
                top.copy(grip.spot).add(offset);
                top.y = grip.top + offset.y + raise;
                claw.hub.position.copy(top);
                claw.hub.scale.set(s * 0.5, s * 0.34, s * 0.5);
                span(claw.cable, top, start.set(top.x, BEAM, top.z), s * 0.05);
                claw.fingers.forEach((f, i) => {
                    const reach = grip.reach[i] + claw.open * s * 0.55;
                    touch.copy(grip.spot).add(offset).addScaledVector(grip.axis, f.side * (reach + s * 0.05));
                    touch.y += raise;
                    root.copy(top).addScaledVector(grip.axis, f.side * s * 0.2);
                    elbow.copy(touch).addScaledVector(grip.axis, f.side * s * 0.32);
                    elbow.y = THREE.MathUtils.lerp(touch.y, top.y, 0.72);
                    span(f.arm, root, elbow, s * 0.1);
                    span(f.tip, elbow, touch, s * 0.085);
                    f.knuckle.position.copy(elbow);
                    f.knuckle.scale.setScalar(s * 0.17);
                    f.pad.position.copy(touch);
                    f.pad.quaternion.identity();
                    f.pad.scale.set(grip.axis.x ? s * 0.07 : s * 0.24, s * 0.2, grip.axis.x ? s * 0.24 : s * 0.07);
                });
                z += top.z;
                used++;
            });
            beam.visible = used > 0;
            if (used) beam.position.z = z / used;
        },
        drop: () => claws.forEach((claw) => (claw.grip = null))
    };
}

// `field` es el hueco libre entre los paneles: la cámara centra ahí la acción
export default function Bed({ ref, field, model, steps, index, held, onPlace, finished, awake, label, onLoad }) {
    const host = useRef(null);
    const api = useRef(null);
    const latest = useRef(null);
    useEffect(() => {
        latest.current = { onPlace, onLoad };
    });
    useImperativeHandle(ref, () => ({ place: () => api.current?.place(), eject: () => api.current?.eject(), sparks: (color) => api.current?.sparks(color), plug: () => api.current?.plug(), pulse: () => api.current?.pulse(), charge: (level) => api.current?.charge(level) }), []);

    useEffect(() => {
        const node = host.current;
        const still = calm();
        let alive = true, ready = false;
        const body = new THREE.Group(); // tumbado: la cabeza hacia -Z y la cara hacia arriba
        body.rotation.x = -Math.PI / 2;
        const focus = { center: new THREE.Vector3(0, 0, -9), size: 20, dir: new THREE.Vector3(0.8, 1, -0.35) };
        const spin = { yaw: 0, pitch: 0, zoom: 1 }; // lo que gira y acerca el jugador, además de la vista del paso
        const eye = new THREE.Vector3(10, 26, 14), look = focus.center.clone(), goal = new THREE.Vector3();
        const offset = new THREE.Vector3(), wish = new THREE.Vector3();
        const ghost = hologram('#5bc0d0', 0.42), socket = hologram('#7fe0ff', 1);
        const solid = new THREE.MeshStandardMaterial({ color: model.color ?? '#6d777b', metalness: 1, roughness: 0.27 });
        const lift = new Glide(offset), sight = new Glide(eye), aim = new Glide(look), shift = new THREE.Vector3(), front3 = new THREE.Vector3(0, 7.9, -9);
        let raise = 0, letGo = 0, spread = '';
        const finish = new Map(); // acabado de cada malla; en userData se rompería al clonar
        let parts = {}, carrying = false, dragging = false, placing = false, standing = 0, current = null, orbit = 0;
        // Arranque: ojos apagados hasta el encendido, cable y luz de la sala
        const eyes = []; // { material, base, glow }
        let link = null, plugged = false, slide = 1, away = 1, flow = 0, charge = 0, ignition = 0, room = 1;
        const wake = (dt, t) => {
            if (ignition) ignition += dt;
            const lit = (i) => ignition > (i ? IGNITION.second : IGNITION.first);
            eyes.forEach((one, i) => {
                const since = ignition - (i ? IGNITION.second : IGNITION.first);
                const goal = ignition ? (lit(i) ? 1 + 2.2 * Math.exp(-since * 1.6) : 0) : charge * (still ? 0.7 : 0.6 + Math.sin(t * 12) * 0.12);
                one.glow = damp(one.glow, goal, 14, dt);
                one.material.emissiveIntensity = one.base * one.glow;
            });
            const shine = eyes.reduce((sum, one) => sum + one.glow, 0) / Math.max(1, eyes.length);
            stare.intensity = shine * 1.8;
            // La sala se oscurece al conectar, se apaga al encender y vuelve cuando se levanta
            const dark = standing ? 1 : ignition ? 0.03 : link ? 0.5 : 1;
            room = damp(room, dark, ignition && !standing ? 7 : 1.4, dt);
            scene.environmentIntensity = room;
            lamp.intensity = 2600 * room;
            rim.intensity = 2.4 * room;
            if (ignition && !standing && !still) spin.zoom = damp(spin.zoom, lit(1) ? 0.5 : 0.85, 1.6, dt);
            if (ignition > IGNITION.stand) handle.stand();
            if (!link) return;
            slide = damp(slide, plugged && !ignition ? 0 : 1, 5, dt);
            link.cable.position.set(slide * 5, slide * 0.8, slide * 1.5);
            link.cable.visible = slide < 0.98 && !standing;
            flow = Math.max(0, flow - dt * 0.9);
            link.beads.forEach((bead, i) => {
                bead.visible = flow > 0.02;
                if (bead.visible) link.curve.getPoint(1 - ((t * 0.55 + i / link.beads.length) % 1), bead.position);
            });
        };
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
                wake(dt, t);
                // Pieza en la grúa
                if (carrying) {
                    lift.to(wish, dragging ? 0.12 : placing ? 0.32 : 0.55, dt);
                    holder.position.copy(offset);
                    if (placing && offset.length() < focus.size * 0.012) {
                        placing = false;
                        carrying = false;
                        offset.set(0, 0, 0);
                        holder.position.set(0, 0, 0);
                        letGo = 1.3;
                        latest.current.onPlace();
                    }
                }
                // La garra sigue a la pieza; al colocarla se abre y sube
                if (!carrying && letGo > 0) {
                    letGo -= dt;
                    if (letGo < 0.75) raise += dt * focus.size * 1.6;
                    if (letGo <= 0) crane.drop();
                }
                crane.pose(shift.copy(offset).applyQuaternion(body.quaternion), carrying || letGo > 0.95, raise, dt);
                crane.crane.visible = !standing;
                guide.visible = carrying && !placing;
                if (guide.visible) {
                    const p = guide.geometry.attributes.position;
                    p.setXYZ(0, focus.center.x + shift.x, focus.center.y + shift.y, focus.center.z + shift.z);
                    p.setXYZ(1, focus.center.x, focus.center.y, focus.center.z);
                    p.needsUpdate = true;
                    guide.computeLineDistances();
                    guide.material.opacity = 0.55 + Math.sin(t * 5) * 0.3;
                }
                recentre();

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
                    // En vertical, la pieza que espera ocupa sitio encima del hueco: se abre el plano hasta colocarla
                    away = damp(away, carrying && !placing && free.aspect <= 1.1 ? 1.4 : 1, 3, dt);
                    // Cabe la pieza y su hueco: en pantallas estrechas hace falta alejarse
                    const distance = Math.max(focus.size * 1.95, 2.4) * Math.max(1, 1.05 / free.aspect) * free.shrink * spin.zoom * away;
                    goal.copy(facing()).multiplyScalar(distance).add(focus.center);
                    aim.to(focus.center, 0.9, dt);
                }
                camera.up.lerpVectors(HEADWARD, UP, standing ? THREE.MathUtils.smoothstep(standing, 0, 1) : 0).normalize();
                sight.to(goal, still ? 0.03 : 1.1, dt);
                camera.position.copy(eye);
                camera.lookAt(look);
            }
        });
        if (!stage) {
            queueMicrotask(() => alive && latest.current.onLoad('failed'));
            return () => {
                alive = false;
            };
        }
        const { scene, camera } = stage;
        // Dirección de la cámara: la del paso más lo que haya girado el jugador
        const angle = new THREE.Spherical(), toward = new THREE.Vector3();
        const facing = () => {
            // La unidad está tumbada, pero se mira como si estuviera de pie: «arriba» es la coronilla (-Z)
            const { x, y, z } = focus.dir;
            angle.setFromVector3(toward.set(x, -z, y).normalize());
            angle.theta += spin.yaw;
            angle.phi = THREE.MathUtils.clamp(angle.phi - spin.pitch, 0.15, 2.7);
            toward.setFromSpherical(angle);
            return toward.set(toward.x, toward.z, -toward.y);
        };
        // Desplaza la imagen para que el centro caiga en el hueco libre entre paneles
        const free = { aspect: 1, shrink: 1 };
        const recentre = () => {
            const all = node.getBoundingClientRect(), gap = field?.current?.getBoundingClientRect();
            if (!all.width || !all.height) return;
            const use = gap?.width > 60 && gap.height > 60 && !standing ? gap : all;
            const x = Math.round(all.left + all.width / 2 - use.left - use.width / 2), y = Math.round(all.top + all.height / 2 - use.top - use.height / 2);
            const key = `${all.width} ${all.height} ${x} ${y}`;
            free.aspect = use.width / use.height;
            free.shrink = Math.min(1.8, all.height / use.height);
            if (key === spread) return;
            spread = key;
            camera.setViewOffset(all.width, all.height, x, y, all.width, all.height);
        };
        scene.fog = new THREE.Fog('#040607', 45, 95);
        buildBed(scene);
        const crane = buildCrane(scene);
        const guide = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)), new THREE.LineDashedMaterial({ color: '#9fe9f7', dashSize: 0.12, gapSize: 0.08, transparent: true, depthTest: false }));
        guide.frustumCulled = false;
        guide.visible = false;
        scene.add(guide);
        const lamp = new THREE.SpotLight('#dff6ff', 2600, 80, 0.7, 0.7);
        lamp.position.set(-7, 26, -4);
        lamp.target.position.set(0, 0, -10);
        const rim = new THREE.DirectionalLight('#5bc0d0', 2.4);
        rim.position.set(12, 6, -22);
        const alert = new THREE.PointLight('#ff2e1c', 0, 30);
        alert.position.set(0, 6, -8);
        const front = new THREE.DirectionalLight('#e8f7ff', 0); // acompaña a la cámara al ponerse en pie
        front.target.position.set(0, 8, -9);
        const stare = new THREE.PointLight(model.eye, 0, 7, 1.6); // la luz que sale de los ojos
        body.add(stare);
        scene.add(front, front.target, lamp, lamp.target, rim, alert, body, sparkPoints);

        const point = new THREE.Vector3(), plane = new THREE.Plane(), ray = new THREE.Raycaster(), mouse = new THREE.Vector2(), hit = new THREE.Vector3();
        const pointer = (e) => {
            const box = node.getBoundingClientRect();
            mouse.set(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1);
            ray.setFromCamera(mouse, camera);
            camera.getWorldDirection(point);
            plane.setFromNormalAndCoplanarPoint(point, focus.center);
            return ray.ray.intersectPlane(plane, hit) ? hit.clone().sub(focus.center) : null;
        };
        // Dónde se ve la pieza sobre el plano del hueco, y al revés: el punto elevado hacia la
        // cámara que se ve en ese mismo sitio. Así se arrastra por delante de la unidad
        const seen = (at) => {
            point.copy(at).applyQuaternion(body.quaternion).add(focus.center);
            ray.set(camera.position, point.sub(camera.position).normalize());
            return ray.ray.intersectPlane(plane, hit) ? hit.clone().sub(focus.center) : new THREE.Vector3();
        };
        const raised = (flat) => {
            point.copy(camera.position).sub(focus.center).sub(flat).normalize();
            return flat.clone().addScaledVector(point, liftOf(flat.toArray(), point.toArray(), focus.size)).applyQuaternion(flatten);
        };
        // Sobre la pieza, el gesto la arrastra; fuera de ella, gira la cámara. Dos dedos acercan
        const fingers = new Map(), grabbed = new THREE.Vector3(), over = new THREE.Vector3(), flatten = body.quaternion.clone().invert(), ball = new THREE.Sphere();
        let turning = false, pinch = 0;
        const zoomBy = (k) => (spin.zoom = THREE.MathUtils.clamp(spin.zoom * k, 0.45, 2.2));
        const spread2 = () => {
            const [a, b] = [...fingers.values()];
            return Math.hypot(a.x - b.x, a.y - b.y);
        };
        const down = (e) => {
            fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            node.setPointerCapture(e.pointerId);
            if (fingers.size === 2) {
                dragging = false;
                turning = false;
                pinch = spread2();
                return;
            }
            const at = current && pointer(e);
            ball.center.copy(focus.center).add(shift.copy(offset).applyQuaternion(body.quaternion));
            // Nunca menos de 32 px: las piezas pequeñas también se cogen con el dedo
            const pixel = (2 * camera.position.distanceTo(ball.center) * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / node.clientHeight;
            ball.radius = Math.max(0.3, focus.size * 0.62, pixel * 32);
            if (carrying && !placing && at && ray.ray.intersectsSphere(ball)) {
                dragging = true;
                grabbed.copy(at).sub(seen(offset));
            } else turning = true;
        };
        const move = (e) => {
            const old = fingers.get(e.pointerId);
            if (!old) return;
            const dx = e.clientX - old.x, dy = e.clientY - old.y;
            old.x = e.clientX;
            old.y = e.clientY;
            if (fingers.size === 2) {
                const now = spread2();
                if (pinch > 0 && now > 0) zoomBy(pinch / now);
                pinch = now;
            } else if (turning) {
                spin.yaw -= dx * 0.006;
                spin.pitch += dy * 0.005;
            } else if (dragging) {
                const at = pointer(e);
                if (!at) return;
                wish.copy(raised(over.copy(at).sub(grabbed)));
                // Cerca del hueco la pieza entra sola
                if (over.length() < focus.size * 0.14) {
                    dragging = false;
                    handle.place();
                }
            }
        };
        const up = (e) => {
            fingers.delete(e.pointerId);
            turning = false;
            if (!dragging) return;
            dragging = false;
            if (over.length() < Math.max(0.3, focus.size * 0.34)) handle.place();
        };
        const wheel = (e) => {
            e.preventDefault();
            zoomBy(Math.exp(e.deltaY * 0.0012));
        };
        node.addEventListener('pointerdown', down);
        node.addEventListener('pointermove', move);
        node.addEventListener('pointerup', up);
        node.addEventListener('pointercancel', up);
        node.addEventListener('wheel', wheel, { passive: false });

        const handle = {
            // Lleva la cámara al paso y enciende el hueco que toca
            show(step, done) {
                if (!ready) return;
                const box = new THREE.Box3();
                Object.entries(parts).forEach(([name, mesh]) => {
                    const mine = step?.parts.includes(name);
                    if (mesh.parent !== body) body.add(mesh);
                    each(mesh, (m) => {
                        m.material = done.has(name) ? finish.get(m) : mine ? socket : ghost;
                        m.renderOrder = done.has(name) ? 0 : 1;
                    });
                    if (mine) box.expandByObject(mesh);
                });
                while (holder.children.length) holder.remove(holder.children[0]);
                carrying = placing = false;
                offset.set(0, 0, 0);
                lift.stop();
                Object.assign(spin, { yaw: 0, pitch: 0, zoom: 1 });
                if (!step || box.isEmpty()) return;
                const world = box.getCenter(new THREE.Vector3());
                focus.center.copy(world);
                focus.size = Math.max(0.5, box.getSize(new THREE.Vector3()).length());
                focus.dir.set(...step.view);
                current = { center: body.worldToLocal(world.clone()), step };
            },
            hold(good) {
                if (!ready || !current) return;
                while (holder.children.length) holder.remove(holder.children[0]);
                current.step.parts.forEach((name) => {
                    if (!parts[name]) return;
                    const copy = parts[name].clone(), looks = [];
                    each(parts[name], (m) => looks.push(finish.get(m)));
                    each(copy, (m) => {
                        const look = looks.shift();
                        m.material = good ? look : bad;
                        m.renderOrder = 2;
                    });
                    holder.add(copy);
                });
                holder.position.set(0, 0, 0);
                body.updateWorldMatrix(true, true);
                crane.grab(holder.children);
                raise = letGo = 0;
                // Llega por delante de la mesa y espera junto al hueco, sin cruzar la unidad
                const { wait, from } = approach(facing().toArray(), focus.size, free.aspect > 1.1);
                wish.set(...wait).applyQuaternion(flatten);
                offset.set(...from).applyQuaternion(flatten);
                lift.stop();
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
                offset.set(0, 0, 0);
                crane.drop();
                alert.intensity = 500;
                setTimeout(() => (alert.intensity = 0), 260);
            },
            sparks(color = '#ffd9a0') {
                if (still) return;
                sparkMat.color.set(color);
                sparkMat.size = Math.max(0.03, focus.size * 0.013);
                sparkLife = 1;
                const p = sparkGeo.attributes.position;
                speeds.forEach((v, i) => {
                    v.set(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).multiplyScalar(focus.size * 2.4);
                    p.setXYZ(i, focus.center.x, focus.center.y, focus.center.z);
                });
            },
            // Enfoca la cara y deja la consola lista para conectar
            connect() {
                if (!ready || link) return;
                body.updateWorldMatrix(true, true);
                const box = new THREE.Box3(), temple = new THREE.Box3(), sockets = new THREE.Box3();
                ['skull', 'jaw', 'eyeL', 'eyeR'].forEach((name) => parts[name] && box.expandByObject(parts[name]));
                ['eyeL', 'eyeR'].forEach((name) => parts[name] && sockets.expandByObject(parts[name]));
                temple.setFromObject(parts.plate ?? parts.cpu);
                const port = temple.getCenter(new THREE.Vector3());
                port.x = temple.max.x - 0.04;
                box.getCenter(focus.center);
                focus.size = box.getSize(new THREE.Vector3()).length() * 0.92;
                focus.dir.set(0.55, 1, 0.12);
                const between = sockets.getCenter(new THREE.Vector3());
                between.y = sockets.max.y + 0.55;
                stare.position.copy(body.worldToLocal(between));
                current = null;
                crane.drop();
                link = buildCable(scene, port);
            },
            plug() {
                plugged = true;
                flow = 1;
            },
            pulse: () => (flow = 1),
            charge: (level) => (charge = level),
            ignite() {
                if (!ignition) ignition = 0.001;
            },
            stand() {
                if (!standing) standing = 0.001;
            }
        };
        // Los componentes equivocados llegan con otro acabado
        const bad = new THREE.MeshStandardMaterial({ color: '#8a6a3c', metalness: 0.7, roughness: 0.6 });
        api.current = handle;

        const names = steps.flatMap((s) => s.parts);
        // Se monta con las piezas del usuario, si las ha importado
        let told = 0;
        const progress = (value) => {
            const percent = Math.floor(value * 100);
            if (!alive || percent === told) return;
            told = percent;
            latest.current.onLoad(percent);
        };
        const own = fetchParts(model.id, progress).catch((error) => {
            if (model.own) throw error; // sin sus piezas no hay nada que montar
            console.error(error);
            return null;
        });
        Promise.all([loadEndo(names), own])
            .then(([loaded, gltf]) => dressEndo(loaded, names, model.id, gltf))
            .then((loaded) => {
                if (!alive) return;
                parts = loaded;
                Object.entries(parts).forEach(([name, part]) => {
                    each(part, (mesh) => {
                        const kind = mesh.material.name;
                        if (name.startsWith('eye') && (!kind || kind === 'optica')) {
                            mesh.material = mesh.material.clone(); // cada ojo se enciende por su cuenta
                            mesh.material.emissive.set(model.eye);
                            eyes[name === 'eyeL' ? 0 : 1] = { material: mesh.material, base: mesh.material.emissiveIntensity, glow: 0 };
                            mesh.material.emissiveIntensity = 0;
                        }
                        else if (kind) {
                            mesh.material.side = THREE.DoubleSide;
                        } else if (!['cpu', 'ram', 'cell'].includes(name)) {
                            mesh.material.dispose();
                            mesh.material = solid;
                        }
                        finish.set(mesh, mesh.material);
                    });
                    body.add(part);
                });
                ready = true;
                node.dispatchEvent(new Event('ready'));
                latest.current.onLoad('ready');
            })
            .catch((error) => {
                console.error(error);
                if (alive) latest.current.onLoad('failed');
            });
        return () => {
            alive = false;
            api.current = null;
            node.removeEventListener('pointerdown', down);
            node.removeEventListener('pointermove', move);
            node.removeEventListener('pointerup', up);
            node.removeEventListener('pointercancel', up);
            node.removeEventListener('wheel', wheel);
            finish.forEach((m) => m.dispose());
            [ghost, socket, solid, bad].forEach((m) => m.dispose());
            stage.dispose();
        };
    }, [model, steps, field]);

    // Paso actual: también cuando el modelo termina de cargar
    useEffect(() => {
        const node = host.current;
        const show = () => {
            api.current?.show(steps[index], new Set(steps.slice(0, index).flatMap((s) => s.parts)));
            if (finished) api.current?.connect();
            if (awake) api.current?.ignite();
        };
        show();
        node.addEventListener('ready', show);
        return () => node.removeEventListener('ready', show);
    }, [steps, index, finished, awake]);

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
        </div>
    );
}
