'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { mesh } from 'topojson-client';
import world from 'world-atlas/land-110m.json';
import styles from './war.module.css';

const HUMAN = new THREE.Color('#e8f1f2');
const RAD = Math.PI / 180;
// Texto a la izquierda del punto para no pisar al sector vecino
const LEFT = new Set(['sf', 'madrid']);

function toVector(lat, lon, radius = 1) {
    const phi = lat * RAD;
    const theta = lon * RAD;
    return new THREE.Vector3(Math.cos(phi) * Math.sin(theta), Math.sin(phi), Math.cos(phi) * Math.cos(theta)).multiplyScalar(radius);
}

// Arco de círculo máximo entre dos sectores, elevado según la distancia
function arcPoints(a, b, steps = 48) {
    const start = toVector(a.lat, a.lon);
    const end = toVector(b.lat, b.lon);
    const angle = start.angleTo(end);
    return Array.from({ length: steps + 1 }, (_, i) => {
        const k = i / steps;
        const point = start.clone().multiplyScalar(Math.sin((1 - k) * angle)).add(end.clone().multiplyScalar(Math.sin(k * angle)));
        return point.normalize().multiplyScalar(1.004 + Math.sin(k * Math.PI) * angle * 0.12);
    });
}

function segments(lines) {
    const positions = [];
    for (const line of lines) {
        for (let i = 1; i < line.length; i++) positions.push(...line[i - 1].toArray(), ...line[i].toArray());
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
}

// Visor del T-800: líneas de barrido, aberración cromática, viñeta y fallo de señal
const Visor = {
    uniforms: { tDiffuse: { value: null }, time: { value: 0 }, glitch: { value: 0 }, height: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
        uniform sampler2D tDiffuse; uniform float time, glitch, height; varying vec2 vUv;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){
            vec2 uv = vUv; vec2 c = uv - 0.5;
            float row = floor(uv.y * 28.0); float tick = floor(time * 18.0);
            uv.x += (hash(vec2(row, tick)) - 0.5) * 0.16 * glitch * step(0.55, hash(vec2(tick, row)));
            vec2 shift = c * (0.004 + 0.03 * glitch);
            vec3 col = vec3(texture2D(tDiffuse, uv + shift).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - shift).b);
            col *= 0.9 + 0.1 * sin(vUv.y * height * 1.6);
            col *= 1.0 - dot(c, c) * 0.9;
            col = pow(max(col, 0.0), vec3(0.4545));
            col += (hash(vUv + fract(time)) - 0.5) * (0.035 + 0.3 * glitch);
            gl_FragColor = vec4(col, 1.0);
        }`
};

const accentColor = () => new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue('--skynet-red').trim() || '#ff0000');

export default function Globe({ sectors, names, selected, onSelect, effects, timeline, fallback, describe }) {
    const host = useRef(null);
    const scene = useRef(null);
    const labels = useRef(new Map());
    const [failed, setFailed] = useState(false);

    // La geometría no cambia durante la partida: se monta una vez
    useEffect(() => {
        const element = host.current;
        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        let renderer;
        try {
            renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
        } catch {
            queueMicrotask(() => setFailed(true));
            return;
        }
        renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
        element.prepend(renderer.domElement);

        const root = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 20);
        const accent = accentColor();
        const lineOf = (opacity) => new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity });
        const coast = lineOf(0.85);
        const grid = lineOf(0.13);
        const rim = new THREE.ShaderMaterial({
            uniforms: { color: { value: accent.clone() } },
            vertexShader: 'varying vec3 n, v; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); v = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
            fragmentShader: 'uniform vec3 color; varying vec3 n, v; void main(){ float f = pow(1.0 - max(dot(n, v), 0.0), 3.0); gl_FragColor = vec4(color * f * 0.55 + color * 0.012, 1.0); }'
        });
        root.add(new THREE.Mesh(new THREE.SphereGeometry(0.997, 64, 48), rim));

        const land = mesh(world, world.objects.land).coordinates.map((line) => line.map(([lon, lat]) => toVector(lat, lon)));
        root.add(new THREE.LineSegments(segments(land), coast));
        const graticule = [];
        for (let lat = -60; lat <= 60; lat += 30) graticule.push(Array.from({ length: 73 }, (_, i) => toVector(lat, i * 5)));
        for (let lon = 0; lon < 360; lon += 30) graticule.push(Array.from({ length: 33 }, (_, i) => toVector(-80 + i * 5, lon)));
        root.add(new THREE.LineSegments(segments(graticule), grid));

        const arcs = new Map();
        for (const a of sectors) {
            for (const id of a.links) {
                if (arcs.has(`${id}-${a.id}`)) continue;
                const points = arcPoints(a, sectors.find((s) => s.id === id));
                const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), lineOf(0.4));
                arcs.set(`${a.id}-${id}`, { points, line, ends: [a.id, id] });
                root.add(line);
            }
        }

        const composer = new EffectComposer(renderer);
        const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.5, 0.1);
        const visor = new ShaderPass(Visor);
        composer.addPass(new RenderPass(root, camera));
        composer.addPass(bloom);
        composer.addPass(visor);

        const anchors = new Map(sectors.map((s) => [s.id, toVector(s.lat, s.lon, 1.01)]));
        const view = { lat: 30, lon: -60, toLat: 32, toLon: -96, distance: 3.6 };
        const pulses = [];
        let width = 1;
        let height = 1;

        const resize = () => {
            width = Math.max(1, element.clientWidth);
            height = Math.max(1, element.clientHeight);
            renderer.setSize(width, height);
            composer.setSize(width, height);
            visor.uniforms.height.value = height;
            camera.aspect = width / height;
            // En pantallas estrechas la cámara se aleja para que el globo quepa a lo ancho
            view.distance = camera.aspect < 1 ? 3.6 / camera.aspect : 3.8;
            // En escritorio el registro ocupa la parte baja: se sube el globo
            if (width > 960) camera.setViewOffset(width, height, 0, height * 0.045, width, height);
            else camera.clearViewOffset();
            camera.updateProjectionMatrix();
        };
        const observer = new ResizeObserver(resize);
        observer.observe(element);
        resize();

        let drag = null;
        const down = (e) => {
            if (e.target.closest('button')) return;
            drag = { x: e.clientX, y: e.clientY };
            element.setPointerCapture(e.pointerId);
        };
        const moveTo = (e) => {
            if (!drag) return;
            view.toLon -= (e.clientX - drag.x) * 0.3;
            view.toLat = Math.max(-70, Math.min(75, view.toLat + (e.clientY - drag.y) * 0.3));
            drag = { x: e.clientX, y: e.clientY };
        };
        const up = () => {
            drag = null;
        };
        element.addEventListener('pointerdown', down);
        element.addEventListener('pointermove', moveTo);
        element.addEventListener('pointerup', up);
        element.addEventListener('pointercancel', up);

        const projected = new THREE.Vector3();
        let last = 0;
        let slowFrames = 0;
        const frame = (now) => {
            // Equipos sin GPU: si va por debajo de ~20 fps de forma sostenida, se quita lo más caro
            slowFrames = now - last > 50 ? slowFrames + 1 : 0;
            if (slowFrames === 12 && bloom.enabled) {
                bloom.enabled = false;
                renderer.setPixelRatio(1);
                composer.setPixelRatio(1);
            }
            const dt = Math.min(0.05, (now - last) / 1000);
            last = now;
            const ease = still ? 1 : 1 - Math.exp(-dt * 5);
            view.lat += (view.toLat - view.lat) * ease;
            view.lon += (view.toLon - view.lon) * ease;
            camera.position.copy(toVector(view.lat, view.lon, view.distance));
            camera.lookAt(0, 0, 0);

            for (const [id, anchor] of anchors) {
                const label = labels.current.get(id);
                if (!label) continue;
                // Visible solo si el punto mira a la cámara
                const front = anchor.dot(camera.position) > 1.12;
                projected.copy(anchor).project(camera);
                label.style.transform = `translate(${((projected.x + 1) / 2) * width}px, ${((1 - projected.y) / 2) * height}px)${LEFT.has(id) ? ' translateX(-100%)' : ''}`;
                label.style.visibility = front ? 'visible' : 'hidden';
            }

            for (let i = pulses.length - 1; i >= 0; i--) {
                const pulse = pulses[i];
                pulse.age += dt;
                const k = pulse.age / 0.9;
                if (k >= 1) {
                    root.remove(pulse.dot);
                    pulse.dot.geometry.dispose();
                    pulse.dot.material.dispose();
                    pulses.splice(i, 1);
                    continue;
                }
                if (k > 0) {
                    pulse.dot.visible = true;
                    pulse.dot.position.copy(pulse.points[Math.floor(k * (pulse.points.length - 1))]);
                }
            }

            visor.uniforms.time.value = still ? 0 : (now / 1000) % 100;
            visor.uniforms.glitch.value *= Math.exp(-dt * 4);
            composer.render();
        };
        renderer.setAnimationLoop(frame);

        scene.current = {
            focus(sector) {
                view.toLat = Math.max(-50, Math.min(60, sector.lat - 6));
                // Gira siempre por el camino corto
                view.toLon += ((((sector.lon - view.toLon) % 360) + 540) % 360) - 180;
            },
            paint(owners) {
                accent.copy(accentColor());
                coast.color.copy(accent);
                grid.color.copy(accent);
                rim.uniforms.color.value.copy(accent);
                for (const { line, ends } of arcs.values()) {
                    const [a, b] = ends.map((id) => owners.get(id));
                    line.material.color.copy(a === 'resistance' && b === 'resistance' ? HUMAN : accent);
                    line.material.opacity = a === b ? 0.35 : 0.9;
                }
            },
            strike({ from, to, machine }, delay) {
                if (still) return;
                const arc = arcs.get(`${from}-${to}`) ?? arcs.get(`${to}-${from}`);
                if (!arc) return;
                const points = arc.ends[0] === from ? arc.points : arc.points.toReversed();
                const dot = new THREE.Mesh(new THREE.SphereGeometry(0.017, 12, 8), new THREE.MeshBasicMaterial({ color: machine ? accent : HUMAN }));
                dot.visible = false;
                root.add(dot);
                pulses.push({ dot, points, age: -delay });
            },
            glitch() {
                if (!still) visor.uniforms.glitch.value = 1;
            }
        };

        return () => {
            scene.current = null;
            renderer.setAnimationLoop(null);
            observer.disconnect();
            element.removeEventListener('pointerdown', down);
            element.removeEventListener('pointermove', moveTo);
            element.removeEventListener('pointerup', up);
            element.removeEventListener('pointercancel', up);
            root.traverse((o) => {
                o.geometry?.dispose();
                o.material?.dispose();
            });
            bloom.dispose();
            visor.dispose();
            composer.dispose();
            renderer.dispose();
            renderer.domElement.remove();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- posiciones y enlaces son constantes
    }, []);

    useEffect(() => {
        // TimelineSkin cambia el atributo en el mismo commit; se pinta en el siguiente fotograma
        const id = requestAnimationFrame(() => scene.current?.paint(new Map(sectors.map((s) => [s.id, s.owner]))));
        return () => cancelAnimationFrame(id);
    }, [sectors, timeline]);

    useEffect(() => {
        const sector = sectors.find((s) => s.id === selected);
        if (sector) scene.current?.focus(sector);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al cambiar la selección
    }, [selected]);

    useEffect(() => {
        effects.forEach((effect, i) => {
            if (effect.from) scene.current?.strike(effect, i * 0.45);
        });
        if (effects.some((e) => e.violent)) scene.current?.glitch();
    }, [effects]);

    return (
        <div ref={host} className={styles.globe}>
            {failed ? <p className={styles.noGlobe}>{fallback}</p> : null}
            {failed
                ? null
                : sectors.map((s) => (
                      <button
                          key={s.id}
                          type="button"
                          ref={(node) => {
                              if (node) labels.current.set(s.id, node);
                              else labels.current.delete(s.id);
                          }}
                          className={styles.label}
                          data-owner={s.owner}
                          data-connor={s.connor || undefined}
                          data-side={LEFT.has(s.id) ? 'left' : undefined}
                          aria-pressed={selected === s.id}
                          onClick={() => onSelect(s.id)}>
                          <span className={styles.pin} aria-hidden="true" />
                          <span className={styles.labelText}>
                              {names[s.id]}
                              <small className={styles.detail}>{describe(s)}</small>
                          </span>
                      </button>
                  ))}
        </div>
    );
}
