// Formato propio de los modelos 3D: su licencia no deja entregarlos en un archivo que se pueda
// guardar y abrir tal cual. Cabecera (marca, clave y contador) y después el GLB cifrado (AES-CTR).
const MARK = 'SKYN';
const KEY = 32, COUNTER = 16;
export const HEAD = MARK.length + KEY + COUNTER;

export function header(random) {
    const head = new Uint8Array(HEAD);
    head.set(new TextEncoder().encode(MARK));
    head.set(random.subarray(0, KEY + COUNTER), MARK.length);
    return { head, key: head.subarray(MARK.length, MARK.length + KEY), counter: head.subarray(MARK.length + KEY) };
}

export async function unpack(buffer) {
    const bytes = new Uint8Array(buffer);
    if (new TextDecoder().decode(bytes.subarray(0, MARK.length)) !== MARK) throw new Error('Modelo: formato desconocido');
    const key = await crypto.subtle.importKey('raw', bytes.slice(MARK.length, MARK.length + KEY), 'AES-CTR', false, ['decrypt']);
    return crypto.subtle.decrypt({ name: 'AES-CTR', counter: bytes.slice(MARK.length + KEY, HEAD), length: 64 }, key, bytes.subarray(HEAD));
}
