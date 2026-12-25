import * as THREE from 'three';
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

async function fetchModel(url) {
    const response = await fetch(url);
    if (response.status === 204) return null;
    if (!response.ok) throw new Error(`Modelo: ${response.status}`);
    return new GLTFLoader().parseAsync(await response.arrayBuffer(), '');
}

// Cambia las piezas de serie por las del usuario que existan (modelos/piezas.glb)
export async function dressEndo(parts) {
    const gltf = await fetchModel('/api/model?piezas=1');
    gltf?.scene.children.slice().forEach((mesh) => {
        if (!parts[mesh.name]) return;
        parts[mesh.name] = mesh;
    });
    // El chip y la memoria siguen al cráneo del usuario
    if (gltf) ['cpu', 'ram'].forEach((name) => parts[name] && parts[name].position.add(new THREE.Vector3(-0.01, -0.13, 0.06)));
    return parts;
}

// Modelo propio en modelos/terminator.glb, de cualquier escala: se apoya en el suelo
// con la altura del de serie. Un busto suelto se coloca a la altura de la cabeza.
export async function loadCustom(bust) {
    const gltf = await fetchModel('/api/model');
    if (!gltf) return null;
    const model = gltf.scene;
    // El importador ya lo deja a escala, y la cabeza puede girar sobre el cuello
    if (model.userData.colocado) {
        const head = new THREE.Group();
        const neck = new THREE.Vector3(0, 15.75, -0.02);
        head.position.copy(neck);
        ['head', 'eyes'].map((name) => model.getObjectByName(name)).forEach((mesh) => mesh && head.add(mesh) && mesh.position.sub(neck));
        model.add(head);
        return { custom: true, root: model, mixer: null, head, eyes: model.getObjectByName('eyes')?.material, credit: gltf.asset.copyright };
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
    cell: () => new THREE.MeshStandardMaterial({ color: '#5a6a70', metalness: 1, roughness: 0.25, emissive: '#3fb8d0', emissiveIntensity: 0.35 }),
    plasma: () => steel('#6d777b'),
    minigun: () => steel('#6d777b')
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
