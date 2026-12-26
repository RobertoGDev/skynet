'use client';

import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { calm, createStage, damp } from './stage';
import { loadCustom, loadEndo, rig } from './endo';

const BODY = ['skull', 'jaw', 'eyeL', 'eyeR', 'plate', 'neck', 'spine', 'chest', 'shoulders', 'cell', 'pump', 'pelvis', 'upperArmL', 'upperArmR', 'forearmL', 'forearmR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'];
const MIDDLE = 8.7;

// Endoesqueleto que gira sobre su vertical. `bust` encuadra solo la cabeza y los hombros;
// `explore` deja girarlo, acercarlo y desplazarlo; con `rage` abre la mandíbula y grita.
// Encuadres desde fuera: ref.current.view('head' | 'chest' | 'all').
export default function T800({ ref, label, bust = false, explore = false, rage = false }) {
    const host = useRef(null);
    const view = useRef(null);
    const mood = useRef(rage);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        mood.current = rage;
    }, [rage]);
    useImperativeHandle(ref, () => ({ view: (name) => view.current?.(name) }), []);

    useEffect(() => {
        let alive = true, body = null, controls = null, turned = 0.35, fury = 0, goal = null, idle = 0;
        const still = calm();
        const turntable = new THREE.Group();
        const scanner = new THREE.Mesh(
            new THREE.RingGeometry(2.6, 2.75, 72),
            new THREE.MeshBasicMaterial({ color: '#ff2e1c', side: THREE.DoubleSide, transparent: true, opacity: 0.8, depthWrite: false })
        );
        scanner.rotation.x = -Math.PI / 2;

        const stage = createStage(host.current, {
            fov: 26,
            onFrame(dt, t) {
                if (!body) return;
                fury = damp(fury, mood.current ? 1 : 0, mood.current ? 7 : 3, dt);
                // Con el puntero encima se queda quieto para poder mirarlo; enfadado, mira de frente
                idle += dt;
                if (mood.current) turned = damp(turned, Math.round(turned / (Math.PI * 2)) * Math.PI * 2, 6, dt);
                else if (!still && idle > 4) turned += dt * 0.3 * Math.min(1, idle - 4);
                turntable.rotation.y = turned;
                const jolt = still ? 0 : fury * 0.05;
                turntable.position.set((Math.random() - 0.5) * jolt, (Math.random() - 0.5) * jolt, 0);
                scanner.visible = !controls || camera.position.distanceTo(controls.target) > 30;
                scanner.position.y = 9 + Math.sin(t * 0.6) * 8.6;
                body.mixer?.update(still ? 0 : dt);
                if (goal) {
                    const k = still ? 1 : 1 - Math.exp(-4 * dt);
                    camera.position.lerp(goal.eye, k);
                    controls.target.lerp(goal.look, k);
                    if (camera.position.distanceTo(goal.eye) < 0.05) goal = null;
                }
                controls?.update();
                if (!body.head) return;
                // Vigila a un lado y a otro: dos ondas lentas que no llegan a repetirse
                const calmly = still ? 0 : 1 - fury;
                body.head.rotation.set(Math.sin(t * 0.37 + 1) * 0.035 * calmly - fury * 0.12, (Math.sin(t * 0.43) * 0.3 + Math.sin(t * 0.19 + 2) * 0.12) * calmly, still ? 0 : Math.sin(t * 31) * 0.03 * fury);
                if (body.jaw) body.jaw.rotation.x = fury * (0.36 + (still ? 0 : Math.sin(t * 23) * 0.05));
                const pulse = 2 + Math.sin(t * 2.4) * 0.6 + fury * 5;
                if (body.custom) {
                    if (body.glow) body.glow.emissiveIntensity = 0.75 + pulse * 0.12 + fury * 2;
                    return;
                }
                const sway = still ? 0 : Math.sin(t * 1.3) * 0.05;
                body.armL.rotation.set(sway - 0.1, 0, 0.09);
                body.armR.rotation.set(-sway - 0.1, 0, -0.09);
                body.foreL.rotation.x = -0.42 - sway;
                body.foreR.rotation.x = -0.42 + sway;
                body.eyes.forEach((m) => (m.emissiveIntensity = pulse));
            }
        });
        if (!stage) {
            queueMicrotask(() => alive && setFailed(true));
            return () => {
                alive = false;
            };
        }
        const { scene, camera, renderer } = stage;
        const key = new THREE.DirectionalLight('#e2f7ff', bust ? 1.1 : 0.9);
        key.position.set(-7, 22, 16);
        const rim = new THREE.DirectionalLight('#5bc0d0', bust ? 1.6 : 2.2);
        rim.position.set(9, 14, -12);
        const under = new THREE.PointLight('#ff2e1c', 12, 14);
        under.position.set(0, 0.6, 3);
        scene.add(key, rim, under, turntable);

        if (bust) {
            camera.position.set(0, 16.5, 11.5);
            camera.lookAt(0, 16.1, 0);
        } else {
            camera.position.set(0, 10.6, 46);
            camera.lookAt(0, MIDDLE, 0);
            const grid = new THREE.PolarGridHelper(4.4, 24, 5, 72, '#ff2e1c', '#2c6f7e');
            grid.material.transparent = true;
            grid.material.opacity = 0.6;
            scene.add(grid, scanner);
        }
        if (explore) {
            const surface = renderer.domElement;
            controls = new OrbitControls(camera, surface);
            controls.target.set(0, MIDDLE, 0);
            Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, minDistance: 3.5, maxDistance: 60, maxPolarAngle: Math.PI * 0.62, screenSpacePanning: true });
            controls.listenToKeyEvents(host.current);
            controls.keyPanSpeed = 18;
            controls.addEventListener('start', () => (goal = null));
            surface.addEventListener('pointerdown', () => (idle = -1e9)); // al tocarlo deja de girar solo
            const wide = () => Math.max(1, 0.62 / camera.aspect);
            const frames = { all: [MIDDLE, 46], head: [16, 9.5], chest: [12.8, 18], legs: [4.6, 21] };
            view.current = (name) => {
                const [y, far] = frames[name];
                idle = name === 'all' ? 4 : -1e9;
                if (name !== 'all') turned = Math.round(turned / (Math.PI * 2)) * Math.PI * 2;
                goal = { eye: new THREE.Vector3(far * 0.22, y + far * 0.06, far * 0.97 * wide()), look: new THREE.Vector3(0, y, 0) };
            };
        } else idle = 4;
        // El modelo del usuario manda; sin él, el de serie
        loadCustom(bust)
            .catch((error) => {
                console.error('No se pudo leer modelos/terminator.glb', error);
                return null;
            })
            .then((custom) => custom ?? loadEndo(BODY))
            .then((parts) => {
                if (!alive) return;
                if (parts.custom) {
                    turntable.add(parts.root);
                    body = { ...parts, glow: parts.eyes };
                    return;
                }
                const made = rig(parts);
                made.eyes = [parts.eyeL.material, parts.eyeR.material];
                turntable.add(made.root);
                body = made;
            })
            .catch(() => alive && setFailed(true));
        return () => {
            alive = false;
            view.current = null;
            controls?.dispose();
            stage.dispose();
        };
    }, [bust, explore]);

    return (
        <div ref={host} role="img" aria-label={label} tabIndex={explore ? 0 : undefined} style={{ position: 'absolute', inset: 0, cursor: explore ? 'grab' : undefined }}>
            {failed ? <p style={{ padding: '2rem', color: 'var(--dim)' }}>{label}</p> : null}
        </div>
    );
}
