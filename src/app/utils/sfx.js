import { play } from '../audio/engine';

// Sonidos de la partida de Guerra Futura
const SOUNDS = {
    order: () => play('confirm', { volume: 0.6 }),
    scan: () => play('sonar', { volume: 0.8 }),
    servo: () => play('servo', { volume: 0.9 }),
    combat: () => {
        play('launch', { volume: 0.4 });
        setTimeout(() => play('explosion', { volume: 0.9 }), 700);
    },
    alarm: () => play('nuclear', { volume: 0.7 }),
    victory: () => play('boom'),
    defeat: () => play('powerdown')
};

export const playSfx = (name) => SOUNDS[name]?.();
