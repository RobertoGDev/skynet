'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { calm, createStage, damp } from '../three/stage';
import s from './rescue.module.css';

const UP = new THREE.Vector3(0, 1, 0);

// Reparte puntos por igual sobre una esfera
const around = (i, n) => {
    const y = 1 - ((i + 0.5) / n) * 2;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.39996;
    return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
};

// Posición de cada nodo: carpetas en esferas alrededor de su madre
export function layout(nodes) {
    const spot = new Map([['skynet', new THREE.Vector3()]]);
    const depth = new Map([['skynet', 0]]);
    const kids = new Map();
    nodes.forEach((n) => n.parent && kids.set(n.parent, [...(kids.get(n.parent) ?? []), n]));
    const place = (id) => {
        const list = kids.get(id) ?? [];
        const level = depth.get(id);
        const reach = [34, 13, 5][level];
        list.forEach((n, i) => {
            const dir = around(i, list.length);
            // Las ramas crecen hacia fuera para no cruzarse
            if (level) dir.multiplyScalar(0.85).add(spot.get(id).clone().sub(spot.get(nodes.find((m) => m.id === id).parent)).normalize().multiplyScalar(0.75)).normalize();
            else dir.y *= 0.62;
            spot.set(n.id, dir.multiplyScalar(reach).add(spot.get(id)));
            depth.set(n.id, level + 1);
            place(n.id);
        });
    };
    place('skynet');
    return spot;
}

export default function Network({ nodes, at, visited, onVisit, burning, danger, label }) {
    const host = useRef(null);
    const labels = useRef(null);
    const api = useRef(null);
    const latest = useRef(null);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        latest.current = { at, visited, burning, danger, onVisit };
        api.current?.paint();
    });

    useEffect(() => {
        const node = host.current;
        const still = calm();
        const spot = layout(nodes);
        const ids = nodes.map((n) => n.id);
        const ice = new THREE.Color('#5bc0d0'), red = new THREE.Color('#ff2e1c'), pale = new THREE.Color('#dff6ff');
        let yaw = 0.6, pitch = 0.32, zoom = 1, wantYaw = yaw, wantPitch = pitch, dragging = null, fire = 0;
        const center = new THREE.Vector3(), eye = new THREE.Vector3(0, 40, 130), aim = new THREE.Vector3(), p = new THREE.Vector3();

        const stage = createStage(node, {
            fov: 48,
            bloom: 0.45,
            onFrame(dt, t) {
                const now = latest.current;
                const target = nodes.find((n) => n.id === now.at);
                const anchor = target.kind === 'file' ? target.parent : target.id;
                const radius = { root: 62, dir: target.parent === 'skynet' ? 27 : 13, file: 13 }[target.kind] * zoom * Math.max(1, 0.95 / camera.aspect);
                aim.copy(spot.get(anchor));
                if (target.kind === 'file') aim.lerp(spot.get(target.id), 0.45);
                center.lerp(aim, 1 - Math.exp(-(still ? 60 : 2.8) * dt));
                if (!dragging && !still) wantYaw += dt * 0.05;
                yaw = damp(yaw, wantYaw, 7, dt);
                pitch = damp(pitch, wantPitch, 7, dt);
                p.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(radius).add(center);
                eye.lerp(p, 1 - Math.exp(-(still ? 60 : 3.2) * dt));
                camera.position.copy(eye);
                camera.lookAt(center);

                cages.children.forEach((c, i) => {
                    c.rotation.y = still ? 0 : t * (0.12 + (i % 5) * 0.03);
                    c.rotation.x = still ? 0 : t * 0.07;
                });
                pulses.forEach((pulse) => {
                    const k = (t * pulse.speed + pulse.phase) % 1;
                    pulse.mesh.position.lerpVectors(pulse.a, pulse.b, k);
                });
                // Apocalipsis: la red arde y salta en pedazos
                if (now.burning) {
                    fire += dt;
                    network.scale.setScalar(1 + (still ? 0 : fire ** 3 * 0.05));
                    core.intensity = 4000 + fire * 9000;
                    camera.position.x += still ? 0 : (Math.random() - 0.5) * fire * 0.7;
                    camera.position.y += still ? 0 : (Math.random() - 0.5) * fire * 0.7;
                }

                // Etiquetas: solo la vecindad de donde estás
                const w = node.clientWidth, h = node.clientHeight;
                labels.current?.querySelectorAll('button').forEach((el) => {
                    p.copy(spot.get(el.dataset.id)).project(camera);
                    const visible = p.z < 1 && Math.abs(p.x) < 0.98 && Math.abs(p.y) < 0.96;
                    el.style.visibility = visible ? 'visible' : 'hidden';
                    if (!visible) return;
                    const x = ((p.x + 1) / 2) * w, long = el.firstChild.offsetWidth + 24;
                    el.style.transform = `translate(${x}px, ${((1 - p.y) / 2) * h}px)`;
                    el.toggleAttribute('data-left', x + long > w && x > long); // no cabe a la derecha del nodo
                });
            }
        });
        if (!stage) {
            queueMicrotask(() => setFailed(true));
            return;
        }
        const { scene, camera } = stage;
        scene.fog = new THREE.FogExp2('#04080a', 0.0105);
        const core = new THREE.PointLight('#ff2e1c', 900, 90);
        const sun = new THREE.DirectionalLight('#dff6ff', 1.6);
        sun.position.set(20, 40, 30);
        scene.add(sun);
        const network = new THREE.Group();
        network.add(core);
        scene.add(network);

        // Esferas de acero (archivos y núcleos de carpeta)
        const chrome = new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 1, roughness: 0.22 });
        const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), chrome, ids.length);
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), size = new THREE.Vector3();
        const radiusOf = (n) => ({ root: 2.6, dir: n.parent === 'skynet' ? 1.25 : 0.62, file: 0.36 })[n.kind];
        nodes.forEach((n, i) => balls.setMatrixAt(i, m.compose(spot.get(n.id), q.identity(), size.setScalar(radiusOf(n)))));
        network.add(balls);

        // Barras que unen los nodos
        const links = nodes.filter((n) => n.parent);
        const bars = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 7), new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 1, roughness: 0.35 }), links.length);
        const pulses = [];
        const pulseGeo = new THREE.SphereGeometry(0.16, 8, 6), pulseMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2e1c').multiplyScalar(3) });
        links.forEach((n, i) => {
            const a = spot.get(n.parent), b = spot.get(n.id);
            const d = p.copy(b).sub(a);
            const length = d.length();
            q.setFromUnitVectors(UP, d.normalize());
            const r = n.kind === 'file' ? 0.05 : n.parent === 'skynet' ? 0.22 : 0.11;
            bars.setMatrixAt(i, m.compose(a.clone().add(b).multiplyScalar(0.5), q, size.set(r, length, r)));
            if (n.kind === 'dir') {
                const mesh = new THREE.Mesh(pulseGeo, pulseMat);
                network.add(mesh);
                pulses.push({ mesh, a, b, speed: 0.16 + (i % 7) * 0.03, phase: (i * 0.37) % 1 });
            }
        });
        network.add(bars);

        // Jaulas geodésicas alrededor de cada carpeta
        const cages = new THREE.Group();
        const wire = new THREE.MeshBasicMaterial({ color: '#7fd6e6', wireframe: true, transparent: true, opacity: 0.22 });
        const redWire = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2e1c').multiplyScalar(1.4), wireframe: true, transparent: true, opacity: 0.5 });
        const cageGeo = new THREE.IcosahedronGeometry(1, 2);
        nodes.forEach((n) => {
            if (n.kind === 'file') return;
            const cage = new THREE.Mesh(cageGeo, n.kind === 'root' ? redWire : wire);
            cage.position.copy(spot.get(n.id));
            cage.scale.setScalar(radiusOf(n) * 1.9);
            cages.add(cage);
        });
        network.add(cages);

        // Polvo de datos al fondo
        const dust = new Float32Array(1500);
        for (let i = 0; i < 500; i++) {
            const v = around(i, 500).multiplyScalar(70 + ((i * 53) % 70));
            dust.set([v.x, v.y, v.z], i * 3);
        }
        scene.add(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(dust, 3)), new THREE.PointsMaterial({ color: '#5bc0d0', size: 0.35, transparent: true, opacity: 0.6, fog: false })));

        const shade = new THREE.Color();
        api.current = {
            paint() {
                const now = latest.current;
                nodes.forEach((n, i) => {
                    const here = n.id === now.at;
                    shade.copy(now.burning || here || n.kind === 'root' ? red : now.visited.has(n.id) ? ice : pale);
                    if (now.danger && !here) shade.lerp(red, 0.18 * now.danger);
                    balls.setColorAt(i, shade);
                });
                balls.instanceColor.needsUpdate = true;
            }
        };
        api.current.paint();

        // Arrastrar gira; un toque sin arrastre visita el nodo
        const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
        const down = (e) => {
            if (e.target.closest('button')) return;
            dragging = { x: e.clientX, y: e.clientY, moved: 0 };
            node.setPointerCapture(e.pointerId);
        };
        const move = (e) => {
            if (!dragging) return;
            const dx = e.clientX - dragging.x, dy = e.clientY - dragging.y;
            dragging.moved += Math.abs(dx) + Math.abs(dy);
            dragging.x = e.clientX;
            dragging.y = e.clientY;
            wantYaw -= dx * 0.006;
            wantPitch = THREE.MathUtils.clamp(wantPitch + dy * 0.005, -1.1, 1.2);
        };
        const up = (e) => {
            const tap = dragging && dragging.moved < 6;
            dragging = null;
            if (!tap) return;
            const box = node.getBoundingClientRect();
            mouse.set(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2);
            ray.setFromCamera(mouse, camera);
            const hit = ray.intersectObject(balls)[0];
            if (hit) latest.current.onVisit(nodes[hit.instanceId].id);
        };
        const wheel = (e) => {
            e.preventDefault();
            zoom = THREE.MathUtils.clamp(zoom * Math.exp(e.deltaY * 0.001), 0.55, 1.8);
        };
        node.addEventListener('pointerdown', down);
        node.addEventListener('pointermove', move);
        node.addEventListener('pointerup', up);
        node.addEventListener('pointercancel', up);
        node.addEventListener('wheel', wheel, { passive: false });
        return () => {
            api.current = null;
            node.removeEventListener('pointerdown', down);
            node.removeEventListener('pointermove', move);
            node.removeEventListener('pointerup', up);
            node.removeEventListener('pointercancel', up);
            node.removeEventListener('wheel', wheel);
            stage.dispose();
        };
    }, [nodes]);

    const here = nodes.find((n) => n.id === at);
    const focus = here.kind === 'file' ? here.parent : at;
    const shown = nodes.filter((n) => n.parent === focus || n.id === focus);
    return (
        <div ref={host} className={s.network} role="group" aria-label={label}>
            {failed ? <p>WebGL</p> : null}
            <div ref={labels}>
                {shown.map((n) => (
                    <button key={n.id} type="button" data-id={n.id} data-kind={n.kind} data-seen={visited.has(n.id) || undefined} aria-current={n.id === at || undefined} onClick={() => onVisit(n.id)}>
                        <span>
                            {n.name}
                            {n.kind === 'file' ? '' : '/'}
                        </span>
                    </button>
                ))}
            </div>
        </div>
    );
}
