import { SITE } from '../../lib/share.js';

export const SIZE = [1080, 1350]; // vertical 4:5, la que más sitio ocupa en las redes
const RED = '#ff2e1c', ICE = '#7fd6e6', INK = '#e3ecee', DIM = '#93a3a8';
const DISPLAY = "'Terminator', sans-serif", TEXT = "'Saira', sans-serif";
const LEFT = 72;

const picture = (src) =>
    new Promise((done, fail) => {
        const image = new Image();
        image.onload = () => done(image);
        image.onerror = () => fail(new Error(src));
        image.src = src;
    });

// Dibuja la imagen de la partida y la devuelve en JPEG
export async function drawCard(card) {
    const [face] = await Promise.all([picture(`/images/share/${card.face}.webp`), document.fonts.load(`40px 'Terminator'`, 'Ñá¿'), document.fonts.load(`600 40px 'Saira'`, 'Ñá¿')]);
    const [w, h] = SIZE;
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const g = canvas.getContext('2d');
    g.fillStyle = '#040607';
    g.fillRect(0, 0, w, h);
    // Apartada de la marca, que va arriba a la izquierda; los bordes se funden con el fondo
    const [dx, dy] = [100, 80];
    g.drawImage(face, dx, dy, w, h);
    [[dx, 0, dx + 220, 0], [0, dy, 0, dy + 60]].forEach((line) => {
        const fade = g.createLinearGradient(...line);
        fade.addColorStop(0, 'rgb(4 6 7 / 1)');
        fade.addColorStop(1, 'rgb(4 6 7 / 0)');
        g.fillStyle = fade;
        g.fillRect(0, 0, w, h);
    });
    const shade = g.createLinearGradient(0, h * 0.42, 0, h * 0.74);
    shade.addColorStop(0, 'rgb(4 6 7 / 0)');
    shade.addColorStop(1, 'rgb(4 6 7 / 0.94)');
    g.fillStyle = shade;
    g.fillRect(0, 0, w, h);

    const write = (text, y, { size, font = TEXT, weight = 400, color = INK, spacing = 0, max = w - LEFT * 2, x = LEFT }) => {
        g.fillStyle = color;
        g.letterSpacing = `${spacing}px`;
        let now = size;
        do g.font = `${weight} ${now}px ${font}`;
        while (g.measureText(text).width > max && (now -= 2) > 18);
        g.fillText(text, x, y);
        return g.measureText(text).width;
    };
    // Marca, como en la cabecera de la web
    write('CYBERDYNE SYSTEMS', 92, { size: 26, font: DISPLAY, color: '#f87171', spacing: 1.3 });
    write('SKYNET', 150, { size: 58, font: DISPLAY, color: '#ef4444', spacing: 2.9 });

    g.fillStyle = RED;
    g.fillRect(LEFT, 872, 96, 6);
    write(card.title.toUpperCase(), 940, { size: 50, font: DISPLAY, spacing: 2 });
    write(card.value, 1098, { size: 150, font: DISPLAY, color: RED, spacing: 4 });
    write(card.label, 1150, { size: 32, color: ICE });
    write(card.detail, 1194, { size: 32, color: DIM });
    write(card.dare, 1276, { size: 40, weight: 600 });
    write(SITE.replace('https://', ''), 1318, { size: 30, color: ICE });
    return new Promise((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error('canvas'))), 'image/jpeg', 0.92));
}
