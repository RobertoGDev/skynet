import { FaceLandmarker, HandLandmarker, ObjectDetector, PoseLandmarker } from '@mediapipe/tasks-vision';
import { meshOf } from '../../lib/vision/body.js';
import { faceSign, handSigns } from '../../lib/vision/gestures.js';
import { HUMAN, KEEP, createTrust } from '../../lib/vision/trust.js';

const at = (name) => `/api/vision/${name}`;
const FILES = { wasmLoaderPath: at('motor.js'), wasmBinaryPath: at('motor.wasm') };

// Con la gráfica si se puede; si no, con el procesador. El cuerpo va siempre con el procesador:
// su máscara hay que leerla entera y traerla de la gráfica cuesta más que calcularla
async function make(Task, model, options) {
    const build = (delegate) => Task.createFromOptions(FILES, { baseOptions: { modelAssetPath: at(model), delegate }, runningMode: 'VIDEO', ...options });
    if (Task === PoseLandmarker) return build('CPU');
    try {
        return await build('GPU');
    } catch {
        return build('CPU');
    }
}

// Hay una persona delante, aunque el análisis del cuerpo no la encuentre
export const someone = (seen) => seen.faces.length > 0 || seen.things.some((t) => t.label === 'person' && t.score > HUMAN);

export async function openEyes(onStep) {
    const made = [], blank = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
    blank.getContext('2d').fillRect(0, 0, 64, 64);
    try {
        // De uno en uno: comparten el motor, y así un fallo no deja otros a medias
        for (const [id, Task, model, options] of [
            ['objects', ObjectDetector, 'objetos.tflite', { scoreThreshold: KEEP, maxResults: 12 }],
            ['faces', FaceLandmarker, 'caras.task', { numFaces: 3, outputFaceBlendshapes: true, minFacePresenceConfidence: 0.65, minTrackingConfidence: 0.65 }],
            ['hands', HandLandmarker, 'manos.task', { numHands: 2, minHandDetectionConfidence: 0.55, minTrackingConfidence: 0.5 }],
            ['body', PoseLandmarker, 'cuerpo.task', { numPoses: 1, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5, outputSegmentationMasks: true }]
        ]) {
            onStep(id);
            const task = await make(Task, model, options);
            made.push(task);
            task.detectForVideo(blank, 1)?.close?.(); // el primer análisis prepara la gráfica y tarda: mejor durante la carga
        }
    } catch (error) {
        made.forEach((task) => task.close());
        throw error;
    }
    const [objects, faces, hands, body] = made;
    const seen = { things: [], faces: [], hands: [], signs: [], body: null };
    // El cuerpo se analiza en pequeño: su máscara sale del tamaño de la imagen y leerla entera es lento
    const small = document.createElement('canvas'), pen = small.getContext('2d', { willReadFrequently: true });
    // Un detector por fotograma: manos y cuerpo, que son lo que más se mueve, van el doble.
    // Sin nadie delante, el cuerpo cede uno de sus turnos
    const busy = ['hands', 'body', 'faces', 'hands', 'body', 'objects'], idle = ['hands', 'body', 'faces', 'hands', 'objects'];
    // Hay alguien pero se ha perdido su cuerpo: se busca con prioridad
    const lost = ['body', 'hands', 'body', 'faces', 'body', 'objects'];
    // Hay un cuerpo sin confirmar: se busca antes a la persona o su cara
    const check = ['objects', 'faces', 'body', 'hands'];
    const trust = createTrust();
    let turn = 0, last = 1, doubt = false;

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
        },
        body(video, now) {
            const scale = 384 / Math.max(video.videoWidth, video.videoHeight), width = Math.round(video.videoWidth * scale), height = Math.round(video.videoHeight * scale);
            if (small.width !== width || small.height !== height) Object.assign(small, { width, height });
            pen.drawImage(video, 0, 0, width, height);
            const found = body.detectForVideo(small, now), [points] = found.landmarks, mask = found.segmentationMasks?.[0];
            const real = trust(points, seen, now);
            doubt = Boolean(points) && !real;
            seen.body = real && mask ? meshOf(points, { data: mask.getAsFloat32Array(), width: mask.width, height: mask.height }, seen.body) : null;
            found.close();
        }
    };
    return {
        look(video, now, only) {
            const time = Math.max(last + 1, Math.round(now)); // MediaPipe exige tiempos crecientes
            last = time;
            const turns = seen.body ? busy : doubt ? check : someone(seen) ? lost : idle;
            look[only ?? turns[turn++ % turns.length]](video, time);
            seen.signs = handSigns(seen.hands, seen.faces, video.videoWidth / video.videoHeight);
            return seen;
        },
        close: () => made.forEach((task) => task.close())
    };
}
