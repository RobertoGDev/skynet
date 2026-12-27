import { FaceLandmarker, HandLandmarker, ObjectDetector } from '@mediapipe/tasks-vision';
import { faceSign, handSigns } from '../../lib/vision/gestures.js';

const at = (name) => `/api/vision/${name}`;
const FILES = { wasmLoaderPath: at('motor.js'), wasmBinaryPath: at('motor.wasm') };

// Con la gráfica si se puede; si no, con el procesador
async function make(Task, model, options) {
    const build = (delegate) => Task.createFromOptions(FILES, { baseOptions: { modelAssetPath: at(model), delegate }, runningMode: 'VIDEO', ...options });
    try {
        return await build('GPU');
    } catch {
        return build('CPU');
    }
}

export async function openEyes(onStep) {
    const made = [], blank = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
    blank.getContext('2d').fillRect(0, 0, 64, 64);
    try {
        // De uno en uno: comparten el motor, y así un fallo no deja otros a medias
        for (const [id, Task, model, options] of [
            ['objects', ObjectDetector, 'objetos.tflite', { scoreThreshold: 0.42, maxResults: 8 }],
            ['faces', FaceLandmarker, 'caras.task', { numFaces: 3, outputFaceBlendshapes: true, minFacePresenceConfidence: 0.65, minTrackingConfidence: 0.65 }],
            ['hands', HandLandmarker, 'manos.task', { numHands: 2, minHandDetectionConfidence: 0.55, minTrackingConfidence: 0.5 }]
        ]) {
            onStep(id);
            const task = await make(Task, model, options);
            made.push(task);
            task.detectForVideo(blank, 1); // el primer análisis prepara la gráfica y tarda: mejor durante la carga
        }
    } catch (error) {
        made.forEach((task) => task.close());
        throw error;
    }
    const [objects, faces, hands] = made;
    const seen = { things: [], faces: [], hands: [], signs: [] };
    // Un detector por fotograma: las manos, que son lo que más se mueve, van el doble
    const turns = ['hands', 'faces', 'hands', 'objects'];
    let turn = 0, last = 1;

    const look = {
        objects(video, now) {
            seen.things = objects.detectForVideo(video, now).detections.map(({ boundingBox: b, categories: [c] }) => ({
                label: c.categoryName, score: c.score,
                box: { x: b.originX / video.videoWidth, y: b.originY / video.videoHeight, w: b.width / video.videoWidth, h: b.height / video.videoHeight }
            }));
        },
        faces(video, now) {
            const found = faces.detectForVideo(video, now);
            seen.faces = found.faceLandmarks.map((points, i) => {
                const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
                const x = Math.min(...xs), y = Math.min(...ys);
                const shapes = Object.fromEntries((found.faceBlendshapes[i]?.categories ?? []).map((c) => [c.categoryName, c.score]));
                return { points, box: { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }, nose: points[1], mouth: points[13], chin: points[152], sign: faceSign(shapes) };
            });
        },
        hands(video, now) {
            const found = hands.detectForVideo(video, now);
            seen.hands = found.landmarks.map((points, i) => ({ points, world: found.worldLandmarks[i] }));
        }
    };
    return {
        look(video, now) {
            const time = Math.max(last + 1, Math.round(now)); // MediaPipe exige tiempos crecientes
            last = time;
            look[turns[turn++ % turns.length]](video, time);
            seen.signs = handSigns(seen.hands, seen.faces, video.videoWidth / video.videoHeight);
            return seen;
        },
        close: () => made.forEach((task) => task.close())
    };
}
