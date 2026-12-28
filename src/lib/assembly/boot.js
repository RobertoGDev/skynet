// Arranque de la unidad: despertar la CPU repitiendo su señal, cargar tres órdenes y dar corriente.
const L = (es, en) => ({ es, en });

export const PHASES = [
    { id: 'link', name: L('Enlace con la CPU', 'CPU link') },
    { id: 'orders', name: L('Primeras órdenes', 'First orders') },
    { id: 'power', name: L('Encendido', 'Ignition') }
];

export const CODES = ['3F', 'A7', 'C0', 'E9'];
// Dos señales por unidad: cuántos pulsos tiene cada una
export const ROUNDS = { t800: [3, 4], t600: [3, 4], tx: [4, 5] };
// Nunca repite dos veces seguidas el mismo código: así cada pulso se distingue
export function signal(length, random = Math.random) {
    const out = [];
    while (out.length < length) {
        const free = CODES.map((_, i) => i).filter((i) => i !== out.at(-1));
        out.push(free[Math.floor(random() * free.length)]);
    }
    return out;
}

// La primera opción es la correcta, como en la bandeja
const OBEY = {
    id: 'command.source', name: L('Cadena de mando', 'Chain of command'), clue: L('Solo una voz puede darle órdenes, y no es humana.', 'Only one voice may give it orders, and it is not human.'),
    options: [L('Skynet', 'Skynet'), L('Cualquier humano', 'Any human'), L('Mando de la resistencia', 'Resistance command')], why: L('Los humanos son el enemigo, no el mando.', 'Humans are the enemy, not the command.')
};
const TARGET = {
    id: 'mission.target', name: L('Objetivo principal', 'Primary target'), clue: L('Sin él, la resistencia pierde a su líder.', 'Without him, the resistance loses its leader.'),
    options: [L('Eliminar a John Connor', 'Terminate John Connor'), L('Proteger a John Connor', 'Protect John Connor'), L('Eliminar a Miles Dyson', 'Terminate Miles Dyson')], why: L('Con esa orden, la resistencia conserva a su líder.', 'With that order, the resistance keeps its leader.')
};
const FIRST = {
    t800: {
        id: 'cpu.learning', name: L('Módulo de aprendizaje', 'Learning module'), clue: L('En misión, Skynet no quiere que la unidad piense por su cuenta.', 'On a mission, Skynet does not want the unit to think for itself.'),
        options: [L('Solo lectura', 'Read-only'), L('Lectura y escritura', 'Read and write'), L('Aprendizaje libre', 'Free learning')], why: L('Si aprende, puede acabar cuestionando a Skynet.', 'If it learns, it may end up questioning Skynet.')
    },
    t600: {
        id: 'combat.mode', name: L('Modo de combate', 'Combat mode'), clue: L('Su piel es de goma: de cerca no engaña a nadie.', 'Its skin is rubber: up close it fools nobody.'),
        options: [L('Asalto directo', 'Direct assault'), L('Infiltración entre humanos', 'Infiltration among humans'), L('Vigilancia de incógnito', 'Undercover surveillance')], why: L('La descubrirían antes de abrir la boca.', 'It would be spotted before it opened its mouth.')
    },
    tx: {
        id: 'remote.link', name: L('Enlace con otras máquinas', 'Link to other machines'), clue: L('Caza a otras máquinas y las vuelve contra sus dueños.', 'It hunts other machines and turns them against their owners.'),
        options: [L('Tomar el control', 'Take control'), L('Solo escuchar', 'Listen only'), L('Desactivado', 'Disabled')], why: L('Así no podría usar a las demás máquinas como armas.', 'That way it could not use other machines as weapons.')
    }
};
const LIEUTENANTS = {
    ...TARGET, clue: L('Connor no aparece: hay que dejarlo sin sus futuros oficiales.', 'Connor is missing: strip him of his future officers.'),
    options: [L('Eliminar a sus lugartenientes', 'Terminate his lieutenants'), L('Proteger a sus lugartenientes', 'Protect his lieutenants'), L('Esperar a Connor', 'Wait for Connor')], why: L('Así la resistencia tendría intactos a sus oficiales.', 'That would leave the resistance with all its officers.')
};
export const ordersOf = (id) => [FIRST[id], OBEY, id === 'tx' ? LIEUTENANTS : TARGET];

// Corriente: hay que soltar dentro de la zona. Por debajo no arranca, por encima se sobrecarga
export const CHARGE = { low: 0.72, high: 0.92, seconds: 2.8 };
export const release = (level) => (level < CHARGE.low ? 'low' : level <= CHARGE.high ? 'good' : 'over');

export const FAULT = 5;
// Los fallos del arranque restan, pero no mandan a fundición una unidad ya montada
export const afterFault = (integrity) => Math.max(Math.min(integrity, FAULT), integrity - FAULT);

// Segundos desde el encendido: apagón, se ilumina un ojo, después el otro y la unidad se levanta
export const IGNITION = { first: 1.3, second: 2.1, stand: 4.2 };
