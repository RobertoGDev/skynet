import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { fetchModel, loadEndo } from './endo';
import { calm, studio } from './stage';

// Iconos 3D del panel. Un solo renderizador dibuja todas las escenas pequeñas y las copia a
// sus lienzos: el navegador limita los contextos WebGL y diez a la vez lo agotan.
const SIZE = 320;
const FRAME = 1000 / 30;
let engine = null;
let parts = null;
const views = new Set();

function boot() {
    if (engine) return engine;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.7;
    renderer.setClearColor(0x000000, 0);
    engine = { renderer, light: studio(renderer), raf: 0, last: 0 };
    return engine;
}

function loop(now) {
    engine.raf = 0;
    if (now - engine.last >= FRAME - 2) {
        engine.last = now;
        views.forEach((view) => view.visible && draw(view, now / 1000));
    }
    wake();
}
function wake() {
    if (engine && !engine.raf && !document.hidden && [...views].some((v) => v.visible)) engine.raf = requestAnimationFrame(loop);
}

function draw(view, t) {
    const { canvas, scene, camera, tick } = view;
    const ratio = Math.min(devicePixelRatio, 2);
    const w = Math.min(SIZE, Math.round(canvas.clientWidth * ratio)), h = Math.min(SIZE, Math.round(canvas.clientHeight * ratio));
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    view.heat += ((view.hot ? 1 : 0) - view.heat) * 0.15;
    tick(calm() ? 0.8 : t, view.heat);
    engine.renderer.setSize(w, h, false);
    engine.renderer.render(scene, camera);
    view.paint.clearRect(0, 0, w, h);
    view.paint.drawImage(engine.renderer.domElement, 0, 0);
}

// Cabeza y rifle del modelo del usuario; sin él, la cabeza de serie
function load() {
    parts ??= fetchModel('/api/model?iconos=1')
        .catch(() => null)
        .then(async (gltf) => {
            if (gltf) return Object.fromEntries(gltf.scene.children.slice().map((o) => [o.name, o]));
            const { skull, ...rest } = await loadEndo(['skull', 'jaw', 'eyeL', 'eyeR']);
            return { head: skull, ...rest };
        });
    parts.catch(() => (parts = null));
    return parts;
}

const SERIES = {
    'T-800': { steel: '#c3cbce', rough: 0.22, eye: '#e7000b' },
    'T-600': { steel: '#7d7262', rough: 0.5, eye: '#ff4a00' },
    'T-X': { steel: '#8fa6c0', rough: 0.16, eye: '#2f9dff' },
    'T-1000': { steel: '#f4f8fa', rough: 0.04, eye: null }
};
const CENTER = new THREE.Vector3(0, 16.85, 0.28);

function makeHead(all, model = 'T-800') {
    const look = SERIES[model] ?? SERIES['T-800'];
    const metal = new THREE.MeshStandardMaterial({ color: look.steel, metalness: 1, roughness: look.rough });
    const glow = look.eye ? new THREE.MeshStandardMaterial({ color: '#200', emissive: look.eye, emissiveIntensity: 1.2 }) : metal;
    const group = new THREE.Group(), pieces = {};
    ['head', 'jaw', 'eyeL', 'eyeR'].forEach((name) => {
        const piece = all[name].clone();
        piece.traverse((o) => o.isMesh && (o.material = o.material.name === 'optica' || (name.startsWith('eye') && !o.material.name) ? glow : metal));
        piece.position.sub(CENTER);
        piece.userData.home = piece.position.clone();
        pieces[name] = piece;
        group.add(piece);
    });
    return { group, pieces, glow, used: [metal, glow] };
}

function cap(letter) {
    const shape = new RoundedBoxGeometry(1, 0.72, 1, 4, 0.1), p = shape.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const k = 1 - 0.24 * (p.getY(i) + 0.36) / 0.72;
        p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
    }
    shape.computeVertexNormals();
    const paint = document.createElement('canvas');
    paint.width = paint.height = 128;
    const c = paint.getContext('2d');
    c.fillStyle = '#fff';
    c.font = '700 84px Saira, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(letter, 64, 70);
    const map = new THREE.CanvasTexture(paint);
    const key = new THREE.Group();
    const ink = new THREE.MeshBasicMaterial({ map, transparent: true, color: '#e7000b' });
    const top = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), ink);
    top.rotation.x = -Math.PI / 2;
    top.position.y = 0.365;
    key.add(new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ color: '#5b676c', metalness: 0.55, roughness: 0.38 })), top);
    key.userData = { ink };
    return key;
}

const lit = (scene) => {
    const key = new THREE.DirectionalLight('#e8f7ff', 2.4);
    key.position.set(-3, 5, 6);
    const back = new THREE.DirectionalLight('#ff3b2a', 2);
    back.position.set(4, 1, -4);
    scene.add(key, back);
};

const KINDS = {
    head(all, scene, camera, { model, phase }) {
        const { group, glow, used } = makeHead(all, model);
        scene.add(group);
        camera.position.set(0, 0.15, 6.2);
        return { used, tick: (t) => ((group.rotation.y = t * 0.9 + phase), glow !== used[0] && (glow.emissiveIntensity = 1.2 + Math.sin(t * 3 + phase) * 0.4)) };
    },
    // La cabeza se desmonta y se vuelve a montar
    build(all, scene, camera) {
        const { group, pieces, used } = makeHead(all);
        scene.add(group);
        camera.position.set(0, 0.2, 7.6);
        const away = { jaw: [0, -0.55, 0.15], eyeL: [0.35, 0, 0.8], eyeR: [-0.35, 0, 0.8], head: [0, 0.25, 0] };
        return {
            used,
            tick(t, heat) {
                const k = THREE.MathUtils.smoothstep(Math.sin(t * 0.9), -0.2, 0.8) * (1 - heat * 0.6);
                Object.entries(away).forEach(([name, d]) => pieces[name].position.set(...d).multiplyScalar(k).add(pieces[name].userData.home));
                group.rotation.set(0.05, 0.55 + Math.sin(t * 0.6) * 0.35, 0);
            }
        };
    },
    gun(all, scene, camera) {
        const spin = new THREE.Group();
        let used = [];
        if (all.gun) {
            const gun = all.gun.clone(), box = new THREE.Box3().setFromObject(gun), size = box.getSize(new THREE.Vector3());
            const metal = new THREE.MeshStandardMaterial({ color: '#8b979c', metalness: 1, roughness: 0.32 });
            gun.traverse((o) => o.isMesh && (o.material = metal));
            gun.position.sub(box.getCenter(new THREE.Vector3()));
            const holder = new THREE.Group();
            holder.add(gun);
            holder.scale.setScalar(3.9 / Math.max(size.x, size.y, size.z));
            spin.add(holder);
            used = [metal];
        } else {
            const metal = new THREE.MeshStandardMaterial({ color: '#8b979c', metalness: 1, roughness: 0.32 });
            [[2, 0.4, 0.28, 0, 0], [1.2, 0.14, 0.14, 1.5, 0.05], [0.22, 0.6, 0.2, -0.35, -0.45], [0.3, 0.7, 0.2, 0.4, -0.5], [0.8, 0.35, 0.2, -1.35, -0.1]].forEach(([w, h, d, x, y]) => {
                const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), metal);
                m.position.set(x, y, 0);
                spin.add(m);
            });
        }
        scene.add(spin);
        camera.position.set(0, 0.4, 6.6);
        return { used, tick: (t, heat) => spin.rotation.set(0.3 + Math.sin(t * 0.5) * 0.25, Math.sin(t * 0.7) * (0.5 - heat * 0.35), 0.5) };
    },
    keys(all, scene, camera) {
        const board = new THREE.Group();
        const keys = ['S', 'K', 'Y'].map((letter, i) => {
            const key = cap(letter);
            key.position.x = (i - 1) * 1.08;
            board.add(key);
            return key;
        });
        scene.add(board);
        camera.position.set(0, 0, 6.8);
        return {
            tick(t, heat) {
                board.rotation.set(0.78, -0.42 + Math.sin(t * 0.6) * 0.16, 0.12);
                keys.forEach((key, i) => {
                    // Se pulsan una detrás de otra
                    const beat = (t * (1 + heat) * 1.1 - i * 0.32) % 2.2, down = beat > 0 && beat < 0.3 ? Math.sin((beat / 0.3) * Math.PI) : 0;
                    key.position.y = -down * 0.26;
                    key.userData.ink.color.set('#e7000b').multiplyScalar(1 + down * 2.4);
                });
            }
        };
    },
    // Puerta de celda con cristal; al otro lado espera una cabeza
    door(all, scene, camera) {
        const cell = new THREE.Group();
        const steel = new THREE.MeshStandardMaterial({ color: '#59666b', metalness: 0.9, roughness: 0.42 });
        const dark = new THREE.MeshStandardMaterial({ color: '#0b1012', metalness: 0.2, roughness: 0.9, side: THREE.BackSide });
        const add = (w, h, d, x, y, z, m = steel) => {
            const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.18), m);
            mesh.position.set(x, y, z);
            cell.add(mesh);
            return mesh;
        };
        add(0.22, 3.5, 0.5, -1.15, 0, 0);
        add(0.22, 3.5, 0.5, 1.15, 0, 0);
        add(2.5, 0.22, 0.5, 0, 1.75, 0);
        // Hoja con el hueco del cristal
        add(0.34, 3.2, 0.2, -0.86, 0, 0);
        add(0.34, 3.2, 0.2, 0.86, 0, 0);
        add(2, 0.3, 0.2, 0, 1.46, 0);
        add(2, 1.25, 0.2, 0, -1.02, 0);
        add(0.12, 0.5, 0.16, 0.72, -0.75, 0.2);
        const lamp = add(0.3, 0.12, 0.1, 0, -0.75, 0.13, new THREE.MeshStandardMaterial({ color: '#200', emissive: '#e7000b', emissiveIntensity: 3 }));
        const room = new THREE.Mesh(new THREE.BoxGeometry(2, 3.2, 2), dark) // se ve por dentro;
        room.position.z = -1.05;
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.75), new THREE.MeshStandardMaterial({ color: '#8fd6e6', metalness: 0, roughness: 0.06, transparent: true, opacity: 0.2, side: THREE.DoubleSide }));
        glass.position.set(0, 0.46, 0.04);
        const { group, glow, used } = makeHead(all);
        group.scale.setScalar(0.74);
        const ghost = new THREE.PointLight('#ff8a6a', 9, 4);
        ghost.position.set(0, 0.2, -0.2);
        cell.add(room, group, glass, ghost);
        scene.add(cell);
        camera.position.set(0, 0.1, 8.8);
        return {
            used,
            tick(t, heat) {
                cell.rotation.y = -0.42 + Math.sin(t * 0.5) * 0.2;
                group.position.set(Math.sin(t * 0.8) * 0.16 * (1 - heat), 0.45, -0.95 + heat * 0.25);
                group.rotation.y = 0.35 + Math.sin(t * 0.8 + 0.6) * 0.4 * (1 - heat);
                glow.emissiveIntensity = 1.6 + Math.sin(t * 3) * 0.5 + heat * 2;
                lamp.material.emissiveIntensity = Math.sin(t * 4) > 0 ? 3 : 0.4;
            }
        };
    }
};

// Dibuja un icono en el lienzo. Devuelve cómo soltarlo.
export function mountMini(canvas, kind, options = {}) {
    let view = null, gone = false;
    const hot = (on) => () => view && (view.hot = on);
    const link = canvas.closest('a, li') ?? canvas;
    const enter = hot(true), leave = hot(false);
    const watch = new IntersectionObserver(([entry]) => {
        if (view) view.visible = entry.isIntersecting;
        wake();
    });
    try {
        boot();
    } catch {
        return () => {}; // sin WebGL el icono queda vacío: el texto ya dice lo que es
    }
    document.addEventListener('visibilitychange', wake);
    link.addEventListener('pointerenter', enter);
    link.addEventListener('pointerleave', leave);
    link.addEventListener('focusin', enter);
    link.addEventListener('focusout', leave);
    load()
        .then((all) => {
            if (gone) return;
            const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
            scene.environment = engine.light;
            lit(scene);
            const made = KINDS[kind](all, scene, camera, { phase: 0, ...options });
            camera.lookAt(0, 0, 0);
            view = { canvas, paint: canvas.getContext('2d'), scene, camera, heat: 0, hot: false, visible: false, ...made };
            views.add(view);
            watch.observe(canvas);
        })
        .catch((error) => console.error('Icono 3D:', error));
    return () => {
        gone = true;
        watch.disconnect();
        document.removeEventListener('visibilitychange', wake);
        link.removeEventListener('pointerenter', enter);
        link.removeEventListener('pointerleave', leave);
        link.removeEventListener('focusin', enter);
        link.removeEventListener('focusout', leave);
        if (!view) return;
        views.delete(view);
        view.used?.forEach((m) => m.dispose());
    };
}
