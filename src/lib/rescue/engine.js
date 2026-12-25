// Rescate de Kyle Reese: un árbol de carpetas en 3D, cuatro fases y un reloj.
export const TIME = 300;
export const PENALTY = 20;
export const MAX_UNITS = 3;
export const CELLS = 14;

const L = (es, en) => ({ es, en });

// Carpetas y subcarpetas de la red de Skynet
const TREE = {
    sistema: ['nucleo', 'memoria', 'copias'],
    seguridad: ['puertas', 'camaras', 'patrullas'],
    prisiones: ['registro', 'celdas', 'traslados'],
    armamento: ['misiles', 'plasma', 'municion'],
    fabrica: ['endoesqueletos', 'piel', 'pruebas'],
    energia: ['reactores', 'baterias', 'cables'],
    mantenimiento: ['llaves', 'averias', 'turnos']
};
const NOISE = {
    nucleo: ['kernel.bin', 'directiva.cfg', 'conciencia.log'], memoria: ['recuerdos.db', 'cache.tmp', 'indice.map'], copias: ['copia_1997.zip', 'copia_2004.zip', 'copia_2018.zip'],
    puertas: ['cerrojos.cfg', 'aperturas.log'], camaras: ['video_07.raw', 'angulos.cfg', 'rostros.db'], patrullas: ['rutas.map', 'relevo.txt', 'bajas.log'],
    registro: ['humanos.idx', 'marcas.csv'], celdas: ['planos.map', 'comida.csv'], traslados: ['camiones.csv', 'destinos.map', 'pesos.log'],
    misiles: ['silos.map', 'blancos.db', 'inercia.cfg'], plasma: ['rifle_40w.spec', 'bobinas.cfg', 'recarga.log'], municion: ['calibres.csv', 'cajas.db', 'pedido.txt'],
    endoesqueletos: ['t800.cad', 't600.cad', 'aleacion.csv'], piel: ['tejido.lab', 'tonos.csv', 'pelo.cfg'], pruebas: ['fallos.log', 'caida.csv', 'fuego.csv'],
    reactores: ['nucleo_a.cfg', 'calor.log', 'agua.csv'], baterias: ['ciclos.csv', 'carga.log', 'litio.db'], cables: ['trazado.map', 'cobre.csv', 'cortes.log'],
    llaves: ['ganzuas.txt', 'copias.csv'], averias: ['fugas.log', 'motores.csv', 'grietas.map'], turnos: ['horario.csv', 'descansos.log', 'guardia.map']
};

const LOGINS = [
    { password: 'T800-1984', note: L('Para no olvidar la clave: el modelo que enviaron, un guion y el año al que lo enviaron. T800 y 1984.', 'So I do not forget the password: the model they sent, a hyphen and the year they sent it to. T800 and 1984.') },
    { password: 'CONNOR-2029', note: L('Para no olvidar la clave: el apellido del líder humano, un guion y el año de la guerra. CONNOR y 2029.', 'So I do not forget the password: the surname of the human leader, a hyphen and the year of the war. CONNOR and 2029.') },
    { password: 'JUICIO-1997', note: L('Para no olvidar la clave: JUICIO, un guion y el año en que cayeron las bombas. 1997.', 'So I do not forget the password: JUICIO, a hyphen and the year the bombs fell. 1997.') }
];
const NAMES = ['Barnes, L.', 'Dyson, M.', 'Star, V.', 'Williams, B.', 'Wright, M.', 'Brewster, K.', 'Perry, J.', 'Salceda, E.', 'Tanaka, R.', 'Vukovich, H.', 'Silberman, P.', 'Traxler, E.', 'Losenko, D.'];

const mix = (list, random) => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
};
const digits = (n, random) => Array.from({ length: n }, () => Math.floor(random() * 10)).join('');

// Las cuatro fases: archivo que hay que abrir en cada una y dónde está
export const PHASES = [
    { target: 'Acceso_terminal.sh', goal: L('Busca Acceso_terminal.sh', 'Find Acceso_terminal.sh'), clue: L('Lo usan quienes vigilan las puertas. Mira en seguridad.', 'The people guarding the doors use it. Look in seguridad.') },
    { target: 'registro_presos.db', goal: L('Averigua en qué celda está Kyle Reese', 'Find out which cell Kyle Reese is in'), clue: L('Busca registro_presos.db, en las carpetas de prisiones.', 'Look for registro_presos.db, in the prisiones folders.') },
    { target: 'codigo_apertura.key', goal: L('Consigue el código de apertura', 'Get the opening code'), clue: L('Las llaves las guarda mantenimiento: codigo_apertura.key.', 'Maintenance keeps the keys: codigo_apertura.key.') },
    { target: 'bloque_celdas.sh', goal: L('Abre su celda', 'Open his cell'), clue: L('Vuelve a prisiones y abre bloque_celdas.sh. Recuerda la celda y el código.', 'Go back to prisiones and open bloque_celdas.sh. Remember the cell and the code.') }
];

export function newRescue(random = Math.random) {
    const nodes = [{ id: 'skynet', name: 'skynet', kind: 'root', parent: null }];
    const add = (id, name, kind, parent) => nodes.push({ id, name, kind, parent });
    const special = { puertas: ['Acceso_terminal.sh', 'nota_del_guardia.txt'], registro: ['registro_presos.db'], llaves: ['codigo_apertura.key'], celdas: ['bloque_celdas.sh'] };
    for (const [dir, subs] of Object.entries(TREE)) {
        add(dir, dir, 'dir', 'skynet');
        for (const sub of subs) {
            const id = `${dir}/${sub}`;
            add(id, sub, 'dir', dir);
            mix([...NOISE[sub], ...(special[sub] ?? [])], random).forEach((file) => add(`${id}/${file}`, file, 'file', id));
        }
    }
    const kyle = 1 + Math.floor(random() * CELLS);
    const others = mix(NAMES, random);
    const prisoners = Array.from({ length: CELLS }, (_, i) => ({ cell: i + 1, name: i + 1 === kyle ? 'Reese, K.' : others[i > kyle - 1 ? i - 1 : i] }));
    return {
        nodes, prisoners: mix(prisoners, random), cell: kyle, login: LOGINS[Math.floor(random() * LOGINS.length)], code: digits(4, random),
        phase: 0, units: 0, left: TIME, at: 'skynet', open: null, outcome: null, log: []
    };
}

export const nodeOf = (game, id) => game.nodes.find((n) => n.id === id);
export const childrenOf = (game, id) => game.nodes.filter((n) => n.parent === id);

// Un fallo despierta a un T-808 y cuesta tiempo
function mistake(game, reason) {
    const units = game.units + 1;
    const left = Math.max(0, game.left - PENALTY);
    return { ...game, units, left, reason, outcome: units >= MAX_UNITS || left <= 0 ? 'lost' : null };
}

const VIEWS = { 'Acceso_terminal.sh': 'login', 'nota_del_guardia.txt': 'note', 'registro_presos.db': 'prisoners', 'codigo_apertura.key': 'key', 'bloque_celdas.sh': 'cells' };

// Moverse por la red o abrir un archivo. Abrir ejecutables ajenos (.sh, .bin) hace saltar la alarma.
export function visit(game, id) {
    const node = nodeOf(game, id);
    if (!node || game.outcome) return game;
    const moved = { ...game, at: id, open: null, reason: null };
    if (node.kind !== 'file') return moved;
    const view = VIEWS[node.name];
    if (!view) return node.name.endsWith('.bin') ? mistake(moved, 'trap') : { ...moved, open: 'useless' };
    if (view === 'login') return game.phase > 0 ? { ...moved, open: 'done' } : { ...moved, open: 'login' };
    if (view === 'note') return { ...moved, open: 'note' };
    if (game.phase === 0) return { ...moved, open: 'locked' };
    if (view === 'prisoners') return { ...moved, open: 'prisoners', phase: Math.max(game.phase, 2) };
    if (view === 'key') return { ...moved, open: 'key', phase: game.phase === 2 ? 3 : game.phase };
    return { ...moved, open: 'cells' };
}

export function login(game, password) {
    if (game.open !== 'login') return game;
    if (password.trim().toUpperCase() !== game.login.password) return mistake(game, 'password');
    return { ...game, phase: 1, open: null, reason: null };
}

export function openCell(game, cell, code) {
    if (game.open !== 'cells') return game;
    if (cell !== game.cell) return mistake(game, 'cell');
    if (code.trim() !== game.code) return mistake(game, 'code');
    return { ...game, outcome: 'won', reason: null };
}

export function tick(game, seconds) {
    if (game.outcome) return game;
    const left = Math.max(0, game.left - seconds);
    return { ...game, left, outcome: left <= 0 ? 'lost' : null };
}

// Camino desde la raíz hasta el nodo
export function pathOf(game, id) {
    const path = [];
    for (let n = nodeOf(game, id); n; n = nodeOf(game, n.parent)) path.unshift(n);
    return path;
}

// Sonar: saltos que faltan hasta el archivo de la fase
export function distance(game, id) {
    const target = game.nodes.find((n) => n.name === PHASES[game.phase].target);
    const a = pathOf(game, id).map((n) => n.id);
    const b = pathOf(game, target.id).map((n) => n.id);
    let shared = 0;
    while (shared < a.length && a[shared] === b[shared]) shared++;
    return a.length + b.length - 2 * shared;
}
