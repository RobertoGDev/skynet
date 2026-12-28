import * as THREE from 'three';
import { unpack } from '../../lib/pack.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const HEAD_Y = 16.95;
let pending = null;

// El modelo se descarga una vez y las geometrías se comparten entre pantallas
function load() {
    pending ??= new GLTFLoader().loadAsync('/models/endo.glb').catch((error) => {
        pending = null;
        throw error;
    });
    return pending;
}

// `onProgress` recibe de 0 a 1 lo descargado, si el servidor dice cuánto ocupa
export async function fetchModel(url, onProgress) {
    const response = await fetch(url);
    if (response.status === 204) return null;
    if (!response.ok) throw new Error(`Modelo: ${response.status}`);
    const total = Number(response.headers.get('content-length'));
    const data = onProgress && total && response.body ? await collect(response.body, total, onProgress) : await response.arrayBuffer();
    return new GLTFLoader().parseAsync(await unpack(data), '');
}
async function collect(body, total, onProgress) {
    const chunks = [], reader = body.getReader();
    let size = 0;
    for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        chunks.push(value);
        size += value.length;
        onProgress(Math.min(1, size / total));
    }
    const all = new Uint8Array(size);
    chunks.reduce((at, chunk) => (all.set(chunk, at), at + chunk.length), 0);
    return all.buffer;
}

// Recorre las mallas de una pieza: puede ser una sola o un grupo con varios acabados
export const each = (part, run) => part.traverse((o) => o.isMesh && run(o));

const partsUrl = (series) => `/api/model?piezas=${series}`;
export const hasOwnParts = (series) => fetch(partsUrl(series), { method: 'HEAD' }).then((r) => r.status === 200, () => false);

// Lo que no trae el modelo se reparte por sus huecos: chips en la sien, energía tras el peto
const FIT = {
    t800: { cpu: [[0.475, 17.44, 0.28], [0.3, 1, 1.1]], ram: [[0.475, 17.27, 0.28], [0.4, 0.9, 1.1]], cell: [[0, 13.55, 0.55], [0.7, 0.8, 0.62]], pump: [[0, 12.35, 0.5], [0.75, 0.8, 0.7]] },
    t600: { cpu: [[0.55, 18.42, 0.2], [0.3, 1, 1.1]], ram: [[0.55, 18.24, 0.2], [0.4, 0.9, 1.1]], cell: [[0, 14.9, 0.15], [0.7, 0.8, 0.62]], pump: [[0, 13.6, 0.15], [0.75, 0.8, 0.7]] },
    tx: { cpu: [[0.77, 16.84, 0.6], [0.3, 0.8, 0.8]], ram: [[0.77, 16.68, 0.6], [0.4, 0.7, 0.8]], cell: [[0.05, 13.75, 0.1], [0.6, 0.7, 0.5]], pump: [[0.05, 12.7, 0.1], [0.6, 0.6, 0.5]] }
};
// Cambia las piezas de serie por las del usuario que existan (modelos/piezas.glb, t600.glb,
// tx.glb) y añade las que solo tiene su modelo: cables, pistones, rodillas…
export const fetchParts = (series, onProgress) => fetchModel(partsUrl(series), onProgress);
export function dressEndo(parts, names, series, gltf) {
    if (!gltf) return parts;
    gltf.scene.children.slice().forEach((part) => names.includes(part.name) && (parts[part.name] = part));
    Object.entries(FIT[series]).forEach(([name, [position, scale]]) => {
        if (!parts[name]) return;
        parts[name].position.set(...position);
        parts[name].scale.multiply(new THREE.Vector3(...scale));
    });
    return parts;
}

const JAW = new THREE.Vector3(0, 16.52, 0.5); // bisagra de la mandíbula
// Modelo propio en modelos/terminator.glb, de cualquier escala: se apoya en el suelo
// con la altura del de serie. Un busto suelto se coloca a la altura de la cabeza.
export async function loadCustom(bust) {
    const gltf = await fetchModel(bust ? '/api/model?busto=1' : '/api/model');
    if (!gltf) return null;
    const model = gltf.scene;
    // El importador ya lo deja a escala, y la cabeza puede girar sobre el cuello
    if (model.userData.colocado) {
        const group = (pivot, names) => {
            const made = new THREE.Group();
            made.position.copy(pivot);
            names.map((name) => model.getObjectByName(name)).forEach((part) => part && made.add(part) && part.position.sub(pivot));
            return made;
        };
        const jaw = group(JAW, ['jaw']);
        const neck = new THREE.Vector3(0, 15.75, -0.02);
        // Cada ojo gira sobre el centro de su esfera (la óptica está hundida por delante)
        const looks = ['eyeL', 'eyeR'].map((name) => {
            const ball = new THREE.Box3().setFromObject(model.getObjectByName(name));
            const middle = ball.getCenter(new THREE.Vector3());
            middle.z = ball.min.z + (ball.max.x - ball.min.x) / 2;
            return group(middle, [name]);
        });
        const head = group(neck, ['head']);
        looks.forEach((look) => {
            look.position.sub(neck);
            head.add(look);
        });
        head.add(jaw);
        jaw.position.sub(neck);
        model.add(head);
        if (!bust) model.position.y = -0.91; // las plantas, en el suelo
        let eyes = null;
        head.traverse((o) => o.material?.name === 'optica' && (eyes = o.material));
        return { custom: true, root: model, mixer: null, head, jaw, eyes, looks };
    }
    model.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const middle = box.getCenter(new THREE.Vector3());
    if (!(size.y > 0)) throw new Error('Modelo vacío');
    const whole = size.y > 1.7 * Math.max(size.x, size.z);
    const height = whole ? 18.2 : bust ? 5 : 11;
    const root = new THREE.Group();
    root.scale.setScalar(height / size.y);
    root.position.y = whole ? 0 : (bust ? 15.9 : 8.9) - height / 2;
    model.position.sub(new THREE.Vector3(middle.x, box.min.y, middle.z));
    root.add(model);
    let mixer = null;
    if (gltf.animations.length) {
        mixer = new THREE.AnimationMixer(model);
        mixer.clipAction(gltf.animations[0]).play();
    }
    return { custom: true, root, mixer };
}

export const steel = (color = '#9aa5a9') => new THREE.MeshStandardMaterial({ color, metalness: 1, roughness: 0.27 });
export const redEye = () => new THREE.MeshStandardMaterial({ color: '#2a0402', emissive: '#ff0a02', emissiveIntensity: 2.2, roughness: 0.4 });

const LOOK = {
    eyeL: redEye,
    eyeR: redEye,
    cpu: () => new THREE.MeshStandardMaterial({ color: '#16262b', metalness: 0.7, roughness: 0.35, emissive: '#1b7d92', emissiveIntensity: 0.35 }),
    ram: () => new THREE.MeshStandardMaterial({ color: '#12383f', metalness: 0.5, roughness: 0.4, emissive: '#5bc0d0', emissiveIntensity: 0.3 }),
    cell: () => new THREE.MeshStandardMaterial({ color: '#5a6a70', metalness: 1, roughness: 0.25, emissive: '#3fb8d0', emissiveIntensity: 0.35 })
};

// { nombre: Mesh } con material propio por pieza
export async function loadEndo(names) {
    const gltf = await load();
    const parts = {};
    gltf.scene.children.forEach((source) => {
        if (names && !names.includes(source.name)) return;
        const mesh = new THREE.Mesh(source.geometry, (LOOK[source.name] ?? steel)());
        mesh.name = source.name;
        mesh.position.copy(source.position);
        mesh.quaternion.copy(source.quaternion);
        mesh.scale.copy(source.scale);
        mesh.userData.shared = true; // no liberar la geometría al cerrar una pantalla
        parts[source.name] = mesh;
    });
    return parts;
}

const RIGHT_ARM = ['forearmR', 'handR'];
// Agrupa las piezas en articulaciones para poder animarlas
export function rig(parts) {
    const root = new THREE.Group();
    const joint = (parent, x, y, z, names) => {
        const pivot = new THREE.Group();
        pivot.position.set(x, y, z);
        const origin = new THREE.Vector3();
        parent.updateWorldMatrix(true, false);
        parent.add(pivot);
        for (let p = pivot; p && p !== root; p = p.parent) origin.add(p.position);
        names.forEach((name) => {
            const mesh = parts[name];
            if (!mesh) return;
            mesh.position.sub(origin);
            pivot.add(mesh);
        });
        return pivot;
    };
    const head = joint(root, 0, 16.3, -0.1, ['skull', 'jaw', 'eyeL', 'eyeR', 'plate', 'cpu', 'ram']);
    const armL = joint(root, 2.02, 14.72, -0.05, ['upperArmL']);
    const armR = joint(root, -2.02, 14.72, -0.05, ['upperArmR']);
    const foreL = joint(armL, 0.22, -2.7, -0.03, ['forearmL', 'handL']);
    const foreR = joint(armR, -0.22, -2.7, -0.03, RIGHT_ARM);
    Object.values(parts).forEach((mesh) => mesh.parent ?? root.add(mesh));
    return { root, head, armL, armR, foreL, foreR };
}
