// Por dónde llega la pieza que trae la grúa. La unidad está tumbada con el pecho hacia +Y: la
// pieza espera siempre por delante (del lado del pecho y de la cámara) y nunca bajo la mesa.
// Vectores [x, y, z] en el mundo, relativos al centro del hueco.
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => v.map((n) => n / (Math.hypot(...v) || 1));
const mix = (a, x, b, y) => a.map((n, i) => n * x + b[i] * y);
const HEADWARD = [0, 0, -1];

// Cuánto se acerca a la cámara (por la línea de visión, sin moverse en pantalla) una pieza que
// está a `flat` del hueco: lo bastante para quedar por encima de él. En el hueco vale 0.
export function lift(flat, sight, size) {
    const far = Math.hypot(...flat);
    const need = (0.45 * far - flat[1]) / Math.max(sight[1], 0.3);
    return Math.min(Math.max(0.35 * far, need), size * 1.1);
}

// Punto de espera junto al hueco y punto de entrada. `view`: del hueco a la cámara
export function approach(view, size, wide = true) {
    const sight = unit(view);
    const right = unit(cross(HEADWARD, sight));
    const above = cross(sight, right);
    const side = right[1] > 0 ? 1 : -1; // el lado de la pantalla que da al pecho
    const [x, y] = wide ? [0.46, 0.2] : [0.18, 0.42];
    const flat = mix(right, side * size * x, above, size * y);
    const wait = mix(flat, 1, sight, lift(flat, sight, size));
    const from = mix(mix(wait, 1, right, side * size * 0.35), 1, [0, 1, 0], size * 0.9);
    return { wait, from };
}
