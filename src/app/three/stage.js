import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

// Plató para el cromo: pantallas de luz frías y una roja, sin imágenes externas
export function studio(renderer) {
    const scene = new THREE.Scene();
    const card = (color, power, w, h, x, y, z) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
        m.position.set(x, y, z);
        m.lookAt(0, 0, 0);
        scene.add(m);
    };
    scene.background = new THREE.Color('#06090b');
    card('#bfeaf5', 5, 5, 2, 0, 8, 1);
    card('#5bc0d0', 5, 1.2, 9, -8, 1, -2);
    card('#9fdcec', 5, 1, 8, 7, 2, 5);
    card('#ff2a1a', 6, 3, 1.2, 5, -4, -6);
    card('#33505a', 2, 12, 3, 0, -7, 0);
    card('#e8f6fa', 4, 1.5, 4, -5, 3, 7);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const texture = pmrem.fromScene(scene, 0.03).texture;
    pmrem.dispose();
    scene.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose();
    });
    return texture;
}

// Escena con brillo, ajuste de tamaño y bucle que se detiene fuera de pantalla.
// Devuelve null si no hay WebGL.
export function createStage(host, { fov = 32, bloom = 0.22, chrome = true, onFrame }) {
    let renderer;
    try {
        renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'high-performance' });
    } catch {
        return null;
    }
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.setAttribute('aria-hidden', 'true');
    renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
    host.append(renderer.domElement);

    const scene = new THREE.Scene();
    if (chrome) scene.environment = studio(renderer);
    const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 400);

    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    const composer = new EffectComposer(renderer, target);
    composer.addPass(new RenderPass(scene, camera));
    const glow = new UnrealBloomPass(new THREE.Vector2(1, 1), bloom, 0.35, 1.1);
    composer.addPass(glow);
    composer.addPass(new OutputPass());

    let ratio = Math.min(devicePixelRatio, 2);
    const fit = () => {
        const w = host.clientWidth, h = host.clientHeight;
        if (!w || !h) return;
        renderer.setPixelRatio(ratio);
        composer.setPixelRatio(ratio);
        renderer.setSize(w, h, false);
        composer.setSize(w, h);
        glow.resolution.set((w * ratio) / 2, (h * ratio) / 2);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
    };
    const resize = new ResizeObserver(fit);
    resize.observe(host);
    fit();

    let raf = 0, last = 0, slow = 0, simple = false, onScreen = true, time = 0;
    const frame = (now) => {
        raf = requestAnimationFrame(frame);
        const raw = last ? (now - last) / 1000 : 0.016;
        last = now;
        // Equipos sin GPU: menos resolución y sin brillo antes que ir a tirones
        slow = raw > 0.045 ? slow + 1 : Math.max(0, slow - 1);
        if (slow > 25) {
            slow = 0;
            if (ratio > 1) ratio = 1;
            else if (!simple) simple = true;
            else if (ratio > 0.6) ratio = 0.6;
            fit();
        }
        const dt = Math.min(raw, 0.1);
        time += dt;
        onFrame(dt, time);
        if (simple) renderer.render(scene, camera);
        else composer.render(dt);
    };
    const sync = () => {
        const run = onScreen && !document.hidden;
        if (run && !raf) {
            last = 0;
            raf = requestAnimationFrame(frame);
        } else if (!run && raf) {
            cancelAnimationFrame(raf);
            raf = 0;
        }
    };
    const watch = new IntersectionObserver(([e]) => {
        onScreen = e.isIntersecting;
        sync();
    });
    watch.observe(host);
    document.addEventListener('visibilitychange', sync);
    sync();

    return {
        scene,
        camera,
        renderer,
        glow,
        dispose() {
            cancelAnimationFrame(raf);
            resize.disconnect();
            watch.disconnect();
            document.removeEventListener('visibilitychange', sync);
            scene.traverse((o) => {
                if (o.userData.shared) return;
                o.geometry?.dispose();
                [o.material].flat().forEach((m) => m?.dispose());
            });
            scene.environment?.dispose();
            composer.dispose();
            target.dispose();
            renderer.dispose();
            renderer.forceContextLoss();
            renderer.domElement.remove();
        }
    };
}

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Movimiento con inercia: arranca y frena sin tirones, y tarda `time` segundos en llegar
export class Glide {
    speed = new THREE.Vector3();
    constructor(value) {
        this.value = value;
    }
    stop() {
        this.speed.set(0, 0, 0);
    }
    to(goal, time, dt) {
        const w = 2 / time, k = w * dt, fade = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k);
        for (const axis of ['x', 'y', 'z']) {
            const gap = this.value[axis] - goal[axis];
            const push = (this.speed[axis] + w * gap) * dt;
            this.speed[axis] = (this.speed[axis] - w * push) * fade;
            this.value[axis] = goal[axis] + (gap + push) * fade;
        }
    }
}
// Suavizado independiente de los fps
export const damp = (from, to, speed, dt) => from + (to - from) * (1 - Math.exp(-speed * dt));
