// Graba lo que se ve en la visión (cámara, interfaz y marca) con sus sonidos y, si se quiere, el micrófono. Todo ocurre en el dispositivo
import { tapSound } from '../audio/engine';

export const LIMIT = 30; // segundos
// Primero MP4 con H.264 y AAC, que es lo que aceptan todas las redes
const TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
const SITE = 'skynet.robertog.dev';

export const canRecord = () => typeof MediaRecorder !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype && TYPES.some((type) => MediaRecorder.isTypeSupported(type));

// Medidas del vídeo: la proporción de la pantalla, sin pasar de `longest` y pares, como pide H.264
export function sizeOf(w, h, longest) {
    const scale = longest / Math.max(w, h), even = (n) => Math.max(2, Math.round((n * scale) / 2) * 2);
    return [even(w), even(h)];
}

// `mic` se apaga al terminar de grabar. onEnd recibe el vídeo { blob, type, width, height, seconds } o null si ha fallado
export function createRecorder(width, height, mic, onEnd) {
    // En móviles con poca memoria, vídeo más pequeño para no perder fluidez
    const [w, h] = sizeOf(width, height, (navigator.deviceMemory ?? 8) <= 4 ? 960 : 1280);
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const g = canvas.getContext('2d', { alpha: false });
    const sound = tapSound(mic), picture = canvas.captureStream(30);
    const chunks = [], from = performance.now();
    const repair = import('../../lib/vision/whole.js').catch(() => null); // se pide ya, por si luego no hay red
    let painted = 0, timer = 0, dropped = false, broken = false;
    const release = () => {
        clearTimeout(timer);
        picture.getTracks().forEach((track) => track.stop());
        mic?.getTracks().forEach((track) => track.stop());
        sound?.close();
    };
    let tape;
    try {
        const mimeType = TYPES.find((type) => MediaRecorder.isTypeSupported(type));
        tape = new MediaRecorder(new MediaStream([...picture.getVideoTracks(), ...(sound?.stream.getAudioTracks() ?? [])]), { mimeType, videoBitsPerSecond: 5e6, audioBitsPerSecond: 128e3 });
        tape.ondataavailable = ({ data }) => data.size && chunks.push(data);
        tape.onerror = () => (broken = true); // después siempre llega onstop
        tape.onstop = async () => {
            release();
            if (dropped) return;
            const type = (tape.mimeType || mimeType).split(';')[0], seconds = (performance.now() - from) / 1000;
            if (broken || !chunks.length) return onEnd(null);
            const raw = new Blob(chunks, { type }), tool = await repair;
            const blob = await tool?.wholeVideo(raw, type).catch((problem) => console.error('Vídeo entero:', problem));
            if (!dropped) onEnd({ blob: blob ?? raw, type, width: w, height: h, seconds });
        };
        tape.start();
    } catch (problem) {
        release();
        throw problem;
    }
    const stop = () => tape.state !== 'inactive' && tape.stop();
    timer = setTimeout(stop, LIMIT * 1000);

    return {
        stop,
        drop() {
            dropped = true;
            stop();
        },
        // Se llama en el mismo fotograma en que se dibujan las capas: WebGL no conserva la imagen
        paint(film, hud, floor, now) {
            if (tape.state !== 'recording' || now - painted < 28) return;
            painted = now;
            const { clientWidth: cw, clientHeight: ch } = hud, k = Math.min(w / cw, h / ch), dw = cw * k, dh = ch * k, x = (w - dw) / 2, y = (h - dh) / 2;
            // Si se gira el móvil a media grabación, la imagen se encaja con franjas negras
            g.fillStyle = '#000';
            g.fillRect(0, 0, w, h);
            g.drawImage(film, x, y, dw, dh);
            g.drawImage(hud, x, y, dw, dh);
            // Marca en el hueco que ocupan los botones, que no salen en el vídeo
            const px = Math.round(Math.max(20, Math.min(w, h) * 0.034));
            g.font = `600 ${px}px Saira, sans-serif`;
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.fillStyle = 'rgb(255 233 228 / 0.85)';
            g.fillText(SITE, w / 2, y + dh - Math.max(px, (floor * k) / 2));
        }
    };
}
