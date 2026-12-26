'use client';

import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { calm, createStage, damp } from './stage';
import { loadCustom, loadEndo, rig } from './endo';

const BODY = ['skull', 'jaw', 'eyeL', 'eyeR', 'plate', 'neck', 'spine', 'chest', 'shoulders', 'cell', 'pump', 'pelvis', 'upperArmL', 'upperArmR', 'forearmL', 'forearmR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'];
const MIDDLE = 8.7;
const clamp = THREE.MathUtils.clamp;
const between = (a, b) => a + Math.random() * (b - a);

// Busca objetivos: los ojos saltan al punto nuevo y la cabeza llega detrás. Mientras gira,
// los ojos compensan y siguen clavados en el objetivo, como en una mirada de verdad.
function createGaze() {
    const now = { yaw: 0, pitch: 0, headYaw: 0, headPitch: 0, eyeYaw: 0, eyePitch: 0 };
    let hold = 0.8, lag = 0, jitter = 0, jx = 0, jy = 0;
    return (dt, body, fury) => {
        hold -= dt;
        lag -= dt;
        jitter -= dt;
        if (hold < 0) {
            // Casi siempre un salto grande; a veces, un repaso corto alrededor del mismo punto
            const wide = Math.random() < 0.65;
            now.yaw = clamp(wide ? between(-0.85, 0.85) : now.yaw + between(-0.25, 0.25), -0.85, 0.85);
            now.pitch = clamp(wide ? between(-0.16, 0.2) : now.pitch + between(-0.08, 0.08), -0.16, 0.2);
            hold = wide ? between(1.3, 3) : between(0.35, 0.9);
            lag = 0.14;
        }
        if (jitter < 0) {
            jitter = between(0.25, 0.8);
            jx = between(-0.025, 0.025);
            jy = between(-0.015, 0.015);
        }
        const yaw = (now.yaw - body) * (1 - fury), pitch = now.pitch * (1 - fury);
        if (lag < 0) {
            now.headYaw = damp(now.headYaw, clamp(yaw * 0.8, -0.55, 0.55), 3.2, dt);
            now.headPitch = damp(now.headPitch, pitch * 0.6, 3.2, dt);
        }
        now.eyeYaw = damp(now.eyeYaw, clamp(yaw - now.headYaw + jx, -0.42, 0.42), 38, dt);
        now.eyePitch = damp(now.eyePitch, clamp(pitch - now.headPitch + jy, -0.2, 0.2), 38, dt);
        return now;
    };
}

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
        const gaze = createGaze();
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
                // El busto se balancea despacio para no dar nunca la espalda; el cuerpo entero da la vuelta
                else if (!still && bust) turned = damp(turned, Math.sin(t * 0.15) * 0.5, 1.5, dt);
                else if (!still && idle > 4) turned += dt * 0.14 * Math.min(1, idle - 4);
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
                const look = still ? null : gaze(dt, bust ? turned : 0, fury);
                body.head.rotation.set((look?.headPitch ?? 0) - fury * 0.12, look?.headYaw ?? 0, still ? 0 : Math.sin(t * 31) * 0.03 * fury);
                if (look) body.looks?.forEach((eye) => eye.rotation.set(look.eyePitch, look.eyeYaw, 0));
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
