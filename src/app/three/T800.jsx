'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { calm, createStage } from './stage';
import { loadCustom, loadEndo, rig } from './endo';

const BODY = ['skull', 'jaw', 'eyeL', 'eyeR', 'plate', 'neck', 'spine', 'chest', 'shoulders', 'cell', 'pump', 'pelvis', 'upperArmL', 'upperArmR', 'forearmL', 'forearmR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'];

// Endoesqueleto que gira sobre su vertical. `bust` encuadra solo la cabeza y los hombros.
export default function T800({ label, bust = false }) {
    const host = useRef(null);
    const [failed, setFailed] = useState(false);
    const [credit, setCredit] = useState('');

    useEffect(() => {
        let alive = true;
        let body = null;
        let grid = null;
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
                turntable.rotation.y = still ? 0.5 : t * 0.3 + 0.35;
                scanner.position.y = body.head && body.custom ? 11.6 + Math.sin(t * 0.6) * 6 : 9 + Math.sin(t * 0.6) * 8.6;
                body.mixer?.update(still ? 0 : dt);
                if (!body.head) return;
                // Vigila a un lado y a otro: dos ondas lentas que no llegan a repetirse
                body.head.rotation.set(still ? 0 : Math.sin(t * 0.37 + 1) * 0.035, still ? 0 : Math.sin(t * 0.43) * 0.3 + Math.sin(t * 0.19 + 2) * 0.12, 0);
                const pulse = 2 + Math.sin(t * 2.4) * 0.6;
                if (body.custom) {
                    if (body.glow) body.glow.emissiveIntensity = pulse * 0.8;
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
        const { scene, camera } = stage;
        const key = new THREE.DirectionalLight('#e2f7ff', bust ? 1.3 : 2.2);
        key.position.set(-7, 22, 16);
        const rim = new THREE.DirectionalLight('#5bc0d0', bust ? 1.6 : 4);
        rim.position.set(9, 14, -12);
        const under = new THREE.PointLight('#ff2e1c', 60, 16);
        under.position.set(0, 0.6, 3);
        scene.add(key, rim, under, turntable);

        if (bust) {
            camera.position.set(0, 16.4, 13);
            camera.lookAt(0, 15.9, 0);
        } else {
            camera.position.set(0, 10.6, 50);
            camera.lookAt(0, 8.9, 0);
            grid = new THREE.PolarGridHelper(4.4, 24, 5, 72, '#ff2e1c', '#2c6f7e');
            grid.material.transparent = true;
            grid.material.opacity = 0.6;
            scene.add(grid, scanner);
        }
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
                    // La figura importada llega hasta las rodillas: se encuadra más cerca
                    if (parts.head && !bust) {
                        camera.position.set(0, 12, 40);
                        camera.lookAt(0, 11, 0);
                        grid.position.y = 4.6;
                    }
                    if (!bust) setCredit(parts.credit ?? '');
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
            stage.dispose();
        };
    }, [bust]);

    return (
        <div ref={host} role="img" aria-label={label} style={{ position: 'absolute', inset: 0 }}>
            {credit ? <p style={{ position: 'absolute', inset: '0.6rem 0.75rem auto', color: 'var(--dim)', fontSize: '0.6875rem', lineHeight: 1.35 }}>{credit}</p> : null}
            {failed ? <p style={{ padding: '2rem', color: 'var(--dim)' }}>{label}</p> : null}
        </div>
    );
}
