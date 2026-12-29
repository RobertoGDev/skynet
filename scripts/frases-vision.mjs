// Frases que dice un Terminator, para scripts/voz-terminator.py: las de la Visión T-800 y la de su encendido en el montaje
import { spokenLines } from '../src/lib/vision/catalog.js';

console.log(JSON.stringify([...spokenLines(), ['online-t800', 3, 'Unidad operativa. Objetivo: exterminar a la resistencia.']]));
