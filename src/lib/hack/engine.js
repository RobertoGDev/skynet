// Consola de juego: una red ficticia de cuatro máquinas. Todo ocurre en memoria.
// run(state, línea) devuelve { state, out, fx } y no toca nada externo.

export const HOSTS = {
    satelite: { ip: '10.0.0.2', ports: { 22: 'ssh', 80: 'web' }, password: 'admin' },
    central: { ip: '10.0.0.3', ports: { 22: 'ssh', 502: 'control industrial' }, password: 'turbina1997' },
    fabrica: { ip: '10.0.0.4', ports: { 22: 'ssh', 8080: 'robots' }, password: 'acero-rojo' },
    silo: { ip: '10.0.0.5', ports: { 443: 'web segura', 8022: 'ssh de mantenimiento' }, password: 'crystalpeak' }
};
export const HOME = 'local';
const CODE = 'AMANECER';
const SHIFT = 3;
const caesar = (text, by) => text.replace(/[A-Z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 65 + by + 26) % 26) + 65));

const L = (es, en) => ({ es, en });
const FILES = {
    satelite: {
        'leeme.txt': L('Este satélite sigue con la contraseña de fábrica. Pendiente de cambiar.', 'This satellite still has its factory password. Change pending.'),
        'claves.txt': L('Central eléctrica: turbina1997', 'Power plant: turbina1997')
    },
    central: {
        'turno.txt': L('Si la fábrica pide clave, es acero-rojo. No la apuntes en ningún sitio.', 'If the factory asks for a password, it is acero-rojo. Do not write it down anywhere.'),
        'aviso.txt': L('Sin el proceso refrigeracion, el reactor se para solo en segundos.', 'Without the refrigeracion process, the reactor shuts itself down within seconds.')
    },
    fabrica: {
        'inventario.txt': L('Unidades listas: hk (aérea), tanque (terrestre).', 'Units ready: hk (aerial), tanque (ground).'),
        'silo.txt': L('Silo: el puerto 22 está cerrado. Entrar por el de mantenimiento con crystalpeak.', 'Silo: port 22 is closed. Get in through the maintenance port with crystalpeak.')
    },
    silo: {
        'codigo.enc': L(`${caesar(CODE, SHIFT)}`, `${caesar(CODE, SHIFT)}`),
        'pista.txt': L(`Cifrado César: cada letra se movió ${SHIFT} puestos en el abecedario.`, `Caesar cipher: every letter was moved ${SHIFT} places along the alphabet.`)
    }
};

const PROCS = {
    satelite: [{ pid: 101, name: 'antena' }],
    central: [{ pid: 204, name: 'refrigeracion' }, { pid: 207, name: 'turbina' }],
    fabrica: [{ pid: 310, name: 'soldadura' }],
    silo: [{ pid: 401, name: 'compuertas' }]
};

// Cada misión: objetivo, lección, orden modelo y condición de cumplida
export const MISSIONS = {
    skynet: [
        { id: 'scan', goal: L('Descubre qué máquinas humanas hay en la red.', 'Find out which human machines are on the network.'), teach: L('Antes de atacar hay que mirar. «scan» pregunta a cada dirección si hay alguien.', 'Look before you strike. “scan” asks every address whether anyone is there.'), cmd: 'scan', done: (s) => s.scanned },
        { id: 'sat', goal: L('Entra en el satélite.', 'Get into the satellite.'), teach: L('«ssh» abre una sesión en otra máquina. Muchos aparatos conservan la clave de fábrica: admin.', '“ssh” opens a session on another machine. Many devices keep the factory password: admin.'), cmd: 'ssh satelite', done: (s) => s.visited.satelite },
        { id: 'keys', goal: L('Busca una contraseña olvidada en el satélite.', 'Look for a forgotten password on the satellite.'), teach: L('«ls» lista los archivos y «cat» muestra uno. La gente apunta claves donde no debe.', '“ls” lists files and “cat” shows one. People write passwords where they should not.'), cmd: 'cat claves.txt', done: (s) => s.read['satelite/claves.txt'] },
        { id: 'recon', goal: L('Despliega unidades de reconocimiento desde el satélite.', 'Deploy recon units from the satellite.'), teach: L('«deploy» envía unidades. El reconocimiento frena a quien te rastrea.', '“deploy” sends units out. Recon slows down whoever is tracing you.'), cmd: 'deploy recon', done: (s) => s.units.recon },
        { id: 'plant', goal: L('Entra en la central eléctrica con la clave que has encontrado.', 'Enter the power plant with the password you found.'), teach: L('Una clave filtrada abre la siguiente puerta. A esto se le llama movimiento lateral.', 'One leaked password opens the next door. This is called lateral movement.'), cmd: 'ssh central', done: (s) => s.visited.central },
        { id: 'sabotage', goal: L('Apaga la central: detén su refrigeración.', 'Shut the plant down: stop its cooling.'), teach: L('«ps» enseña los programas en marcha con su número (PID). «kill» detiene el que elijas.', '“ps” shows running programs with their number (PID). “kill” stops the one you choose.'), cmd: 'kill 204', done: (s) => s.blackout },
        { id: 'factory', goal: L('Lee la nota del turno y entra en la fábrica.', 'Read the shift note and get into the factory.'), teach: L('Usa «cat turno.txt» para la clave y después «ssh fabrica».', 'Use “cat turno.txt” for the password, then “ssh fabrica”.'), cmd: 'ssh fabrica', done: (s) => s.visited.fabrica },
        { id: 'army', goal: L('Lanza los HK aéreos y los tanques HK.', 'Launch the aerial HKs and the HK tanks.'), teach: L('Son dos órdenes: «deploy hk» y «deploy tanque».', 'Two orders: “deploy hk” and “deploy tanque”.'), cmd: (s) => (s.units.hk ? 'deploy tanque' : 'deploy hk'), done: (s) => s.units.hk && s.units.tanque },
        { id: 'silo', goal: L('Entra en el silo nuclear.', 'Enter the nuclear silo.'), teach: L('El puerto 22 está cerrado. «scan silo» enseña otro abierto, y ssh acepta el número al final.', 'Port 22 is closed. “scan silo” shows another open one, and ssh takes the number at the end.'), cmd: 'ssh silo 8022', done: (s) => s.visited.silo },
        { id: 'code', goal: L('Descifra el código de lanzamiento.', 'Decrypt the launch code.'), teach: L('En el cifrado César cada letra avanza unos puestos. Para leerlo se retroceden los mismos: 3.', 'In a Caesar cipher each letter moves some places. To read it, move back the same number: 3.'), cmd: 'decrypt codigo.enc 3', done: (s) => s.decoded },
        { id: 'fire', goal: L('Lanza los misiles.', 'Launch the missiles.'), teach: L('«launch» necesita el código que acabas de descifrar.', '“launch” needs the code you have just decrypted.'), cmd: `launch ${CODE}`, done: (s) => s.launched }
    ],
    resistance: [
        { id: 'scan', goal: L('Localiza las máquinas que Skynet está tocando.', 'Locate the machines Skynet is touching.'), teach: L('«scan» recorre la red y dice qué máquinas responden y qué puertas tienen abiertas.', '“scan” sweeps the network and shows which machines answer and which doors are open.'), cmd: 'scan', done: (s) => s.scanned },
        { id: 'plant', goal: L('Entra en la central eléctrica.', 'Get into the power plant.'), teach: L('«ssh» abre una sesión en otra máquina. La clave que te ha dado John Connor es turbina1997.', '“ssh” opens a session on another machine. The password John Connor gave you is turbina1997.'), cmd: 'ssh central', done: (s) => s.visited.central },
        { id: 'worm', goal: L('Encuentra y detén el gusano de Skynet.', 'Find and stop the Skynet worm.'), teach: L('«ps» lista los programas en marcha. Si uno no debería estar, «kill» y su número lo detiene.', '“ps” lists running programs. If one should not be there, “kill” and its number stops it.'), cmd: 'kill 666', done: (s) => s.wormKilled },
        { id: 'wall', goal: L('Cierra la puerta por la que entró: el puerto 502.', 'Close the door it came through: port 502.'), teach: L('Un cortafuegos decide qué puertos aceptan conexiones. El control industrial nunca debe quedar abierto.', 'A firewall decides which ports accept connections. Industrial control must never be exposed.'), cmd: 'firewall block 502', done: (s) => s.blocked['central:502'] },
        { id: 'factory', goal: L('Lee la nota del turno y entra en la fábrica de HK.', 'Read the shift note and enter the HK factory.'), teach: L('«ls» lista los archivos y «cat turno.txt» muestra la nota. Ahí está la clave de la fábrica.', '“ls” lists files and “cat turno.txt” shows the note. The factory password is there.'), cmd: 'ssh fabrica', done: (s) => s.visited.fabrica },
        { id: 'recall', goal: L('Haz volver a los HK y a los tanques.', 'Call back the HKs and the tanks.'), teach: L('«recall» retira unidades: primero «recall hk» y luego «recall tanque».', '“recall” withdraws units: first “recall hk”, then “recall tanque”.'), cmd: (s) => (s.units.hk ? 'recall hk' : 'recall tanque'), done: (s) => !s.units.hk && !s.units.tanque },
        { id: 'sat', goal: L('Recupera el satélite.', 'Take back the satellite.'), teach: L('Skynet entró porque la clave de fábrica seguía puesta: admin. Entra tú también.', 'Skynet got in because the factory password was still set: admin. Get in as well.'), cmd: 'ssh satelite', done: (s) => s.visited.satelite },
        { id: 'passwd', goal: L('Cambia la clave del satélite por una fuerte.', 'Change the satellite password to a strong one.'), teach: L('Una clave fuerte es larga: 12 caracteres o más, con letras y números. Una frase funciona bien.', 'A strong password is long: 12 characters or more, with letters and numbers. A phrase works well.'), cmd: 'passwd no-hay-destino-84', done: (s) => s.strong },
        { id: 'silo', goal: L('Entra en el silo nuclear.', 'Enter the nuclear silo.'), teach: L('El puerto 22 está cerrado; el de mantenimiento es el 8022. La clave es crystalpeak.', 'Port 22 is closed; the maintenance one is 8022. The password is crystalpeak.'), cmd: 'ssh silo 8022', done: (s) => s.visited.silo },
        { id: 'code', goal: L('Descifra el código de anulación.', 'Decrypt the abort code.'), teach: L('En el cifrado César cada letra avanza unos puestos. Para leerlo se retroceden los mismos: 3.', 'In a Caesar cipher each letter moves some places. To read it, move back the same number: 3.'), cmd: 'decrypt codigo.enc 3', done: (s) => s.decoded },
        { id: 'abort', goal: L('Anula el lanzamiento.', 'Abort the launch.'), teach: L('«abort» necesita el código que acabas de descifrar.', '“abort” needs the code you have just decrypted.'), cmd: `abort ${CODE}`, done: (s) => s.aborted }
    ]
};

export const newGame = (role) => ({
    role, host: HOME, awaiting: null, mission: 0, trace: 0, errors: 0, stuck: 0, outcome: null,
    scanned: false, visited: {}, read: {}, blocked: {}, killed: {}, passwords: {},
    units: role === 'resistance' ? { hk: true, tanque: true } : {},
    blackout: false, wormKilled: false, strong: false, decoded: false, launched: false, aborted: false
});

export const missionOf = (state) => MISSIONS[state.role][state.mission] ?? null;
export function modelCommand(state) {
    const mission = missionOf(state);
    if (!mission) return '';
    if (state.awaiting) return state.passwords[state.awaiting] ?? HOSTS[state.awaiting].password;
    return typeof mission.cmd === 'function' ? mission.cmd(state) : mission.cmd;
}

const T = {
    unknown: (c) => L(`No conozco «${c}». Escribe help para ver las órdenes.`, `I don't know “${c}”. Type help to see the commands.`),
    help: L(
        ['scan [máquina]          busca máquinas o puertos', 'ssh <máquina> [puerto]  abre sesión en otra máquina', 'exit                    cierra la sesión', 'ls                      lista los archivos', 'cat <archivo>           muestra un archivo', 'ps                      programas en marcha', 'kill <pid>              detiene un programa', 'firewall block <puerto> cierra un puerto', 'passwd <clave>          cambia la contraseña', 'deploy <unidad>         envía recon, hk o tanque', 'recall <unidad>         retira hk o tanque', 'decrypt <archivo> <n>   descifra moviendo n letras', 'launch <código>         lanza los misiles', 'abort <código>          anula el lanzamiento', 'clear                   limpia la pantalla'].join('\n'),
        ['scan [machine]          finds machines or ports', 'ssh <machine> [port]    opens a session elsewhere', 'exit                    closes the session', 'ls                      lists files', 'cat <file>              shows a file', 'ps                      running programs', 'kill <pid>              stops a program', 'firewall block <port>   closes a port', 'passwd <password>       changes the password', 'deploy <unit>           sends recon, hk or tanque', 'recall <unit>           withdraws hk or tanque', 'decrypt <file> <n>      decrypts by shifting n letters', 'launch <code>           launches the missiles', 'abort <code>            aborts the launch', 'clear                   clears the screen'].join('\n')
    )
};

const procsOf = (s) => [...(PROCS[s.host] ?? []), ...(s.role === 'resistance' && s.host === 'central' ? [{ pid: 666, name: 'skynet_worm' }] : [])].filter((p) => !s.killed[p.pid]);

// Solo claves propias: «__proto__» o «constructor» no son archivos ni máquinas
const own = (table, key) => (key !== undefined && Object.hasOwn(table, key) ? table[key] : undefined);

export function run(state, line) {
    const s = structuredClone(state);
    const out = [];
    const fx = [];
    const say = (text, tone) => out.push({ text, tone });
    const fail = (text, cost = 3) => {
        say(text, 'bad');
        s.errors++;
        s.stuck++;
        s.trace = Math.min(100, s.trace + cost);
        fx.push('error');
    };
    const input = line.trim();
    if (!input || s.outcome) return { state: s, out, fx };

    if (s.awaiting) {
        const host = s.awaiting;
        s.awaiting = null;
        if (input === (s.passwords[host] ?? HOSTS[host].password)) {
            s.host = host;
            s.visited[host] = true;
            say(L(`Sesión abierta en ${host}. Usa ls para mirar alrededor.`, `Session opened on ${host}. Use ls to look around.`), 'good');
            fx.push('door');
        } else fail(L('Contraseña incorrecta. Vuelve a usar ssh.', 'Wrong password. Use ssh again.'), 6);
        return settle(s, out, fx);
    }

    const [name, ...args] = input.split(/\s+/);
    const cmd = name.toLowerCase();
    const arg = args[0]?.toLowerCase();
    const remote = s.host !== HOME;
    const needRemote = () => remote || (fail(L('Aquí no hay nada. Entra primero en una máquina con ssh.', 'Nothing here. First enter a machine with ssh.')), false);

    switch (cmd) {
        case 'help':
        case 'ayuda':
            say(T.help);
            break;
        case 'scan':
            if (arg && !own(HOSTS, arg)) {
                fail(L(`No hay ninguna máquina llamada ${arg}.`, `There is no machine called ${arg}.`));
                break;
            }
            s.scanned = true;
            (arg ? [arg] : Object.keys(HOSTS)).forEach((host) => {
                const ports = Object.entries(HOSTS[host].ports).filter(([port]) => !s.blocked[`${host}:${port}`]).map(([port, service]) => `${port} (${service})`).join(', ');
                say(L(`${host.padEnd(9)} ${HOSTS[host].ip}   abiertos: ${ports}`, `${host.padEnd(9)} ${HOSTS[host].ip}   open: ${ports}`), 'info');
            });
            fx.push('scan');
            break;
        case 'ssh': {
            if (!own(HOSTS, arg)) {
                fail(arg ? L(`No encuentro ${arg}. Usa scan para ver los nombres.`, `Cannot find ${arg}. Use scan to see the names.`) : L('Falta el nombre: ssh satelite', 'Missing name: ssh satelite'));
                break;
            }
            const port = args[1] ?? '22';
            if (!/^ssh/.test(own(HOSTS[arg].ports, port) ?? '') || s.blocked[`${arg}:${port}`]) {
                fail(L(`El puerto ${port} de ${arg} no acepta sesiones. Prueba scan ${arg}.`, `Port ${port} on ${arg} does not accept sessions. Try scan ${arg}.`));
                break;
            }
            s.awaiting = arg;
            say(L(`Contraseña de ${arg}:`, `Password for ${arg}:`));
            break;
        }
        case 'exit':
            if (needRemote()) {
                s.host = HOME;
                say(L('Sesión cerrada.', 'Session closed.'));
            }
            break;
        case 'ls':
            if (needRemote()) say(Object.keys(FILES[s.host]).join('   '), 'info');
            break;
        case 'cat': {
            if (!needRemote()) break;
            const text = own(FILES[s.host], arg);
            if (!text) {
                fail(arg ? L(`No existe ${arg}. Usa ls para ver los nombres.`, `${arg} does not exist. Use ls to see the names.`) : L('Falta el archivo: cat leeme.txt', 'Missing file: cat leeme.txt'));
                break;
            }
            s.read[`${s.host}/${arg}`] = true;
            say(text, 'file');
            break;
        }
        case 'ps':
            if (needRemote()) procsOf(s).forEach((p) => say(`${p.pid}   ${p.name}`, p.pid === 666 ? 'bad' : 'info'));
            break;
        case 'kill': {
            if (!needRemote()) break;
            const proc = procsOf(s).find((p) => String(p.pid) === arg || p.name === arg);
            if (!proc) {
                fail(L('Ese número no existe. Usa ps para ver los programas.', 'That number does not exist. Use ps to see the programs.'));
                break;
            }
            if (s.role === 'resistance' && proc.pid !== 666) {
                fail(L(`¡Cuidado! ${proc.name} mantiene viva la instalación. Se reinicia sola.`, `Careful! ${proc.name} keeps the site alive. It restarts itself.`), 10);
                break;
            }
            s.killed[proc.pid] = true;
            if (proc.pid === 666) {
                s.wormKilled = true;
                s.trace = Math.max(0, s.trace - 15);
                say(L('Gusano eliminado. Skynet pierde el control de la central.', 'Worm removed. Skynet loses control of the plant.'), 'good');
                fx.push('powerup');
            } else if (proc.pid === 204) {
                s.blackout = true;
                say(L('Refrigeración detenida. El reactor se apaga: media California a oscuras.', 'Cooling stopped. The reactor shuts down: half of California goes dark.'), 'good');
                fx.push('blackout');
            } else say(L(`${proc.name} detenido.`, `${proc.name} stopped.`), 'good');
            break;
        }
        case 'firewall': {
            if (!needRemote()) break;
            const port = args[1];
            if (arg !== 'block' || !own(HOSTS[s.host].ports, port)) {
                fail(L('Se usa así: firewall block 502. El puerto tiene que estar abierto aquí.', 'Usage: firewall block 502. The port must be open here.'));
                break;
            }
            if (/^ssh/.test(HOSTS[s.host].ports[port])) {
                fail(L('Si cierras ese puerto te quedas fuera tú también.', 'If you close that port you lock yourself out too.'));
                break;
            }
            s.blocked[`${s.host}:${port}`] = true;
            say(L(`Puerto ${port} cerrado en ${s.host}.`, `Port ${port} closed on ${s.host}.`), 'good');
            fx.push('clamp');
            break;
        }
        case 'passwd': {
            if (!needRemote()) break;
            const next = args[0] ?? '';
            if (next.length < 12 || !/\d/.test(next) || !/[a-z]/i.test(next)) {
                fail(L('Demasiado débil. Mínimo 12 caracteres, con letras y números.', 'Too weak. At least 12 characters, with letters and numbers.'));
                break;
            }
            s.passwords[s.host] = next;
            if (s.host === 'satelite') s.strong = true;
            say(L('Contraseña cambiada. Un programa tardaría siglos en adivinarla.', 'Password changed. A program would need centuries to guess it.'), 'good');
            fx.push('clamp');
            break;
        }
        case 'deploy':
        case 'recall': {
            if (!needRemote()) break;
            const from = { recon: 'satelite', hk: 'fabrica', tanque: 'fabrica' };
            const unit = own({ tank: 'tanque', tanque: 'tanque', hk: 'hk', recon: 'recon' }, arg);
            if (!unit) {
                fail(L('Unidades: recon, hk, tanque.', 'Units: recon, hk, tanque.'));
                break;
            }
            if (from[unit] !== s.host) {
                fail(L(`Las unidades ${unit} se controlan desde ${from[unit]}.`, `${unit} units are controlled from ${from[unit]}.`));
                break;
            }
            if ((cmd === 'deploy') !== (s.role === 'skynet')) {
                fail(s.role === 'skynet' ? L('Skynet no retira a sus máquinas.', 'Skynet does not withdraw its machines.') : L('¡No! Esas máquinas dispararían a los nuestros.', 'No! Those machines would fire on our people.'), 8);
                break;
            }
            s.units[unit] = cmd === 'deploy';
            say(cmd === 'deploy' ? L(`${unit}: unidades en marcha.`, `${unit}: units on the move.`) : L(`${unit}: unidades de vuelta y desarmadas.`, `${unit}: units returned and disarmed.`), 'good');
            fx.push(cmd === 'deploy' ? 'deploy' : 'powerdown');
            break;
        }
        case 'decrypt': {
            if (!needRemote()) break;
            const text = own(FILES[s.host], arg);
            const by = Number(args[1]);
            if (!arg?.endsWith('.enc') || !text) {
                fail(L('Hace falta un archivo cifrado (.enc). Usa ls.', 'You need an encrypted file (.enc). Use ls.'));
                break;
            }
            if (!Number.isInteger(by) || args[1] === undefined) {
                fail(L('Falta cuántas letras mover: decrypt codigo.enc 3', 'Missing how many letters to move: decrypt codigo.enc 3'));
                break;
            }
            const plain = caesar(text.es, -(by % 26));
            say(plain, 'file');
            if (plain === CODE) {
                s.decoded = true;
                fx.push('confirm');
            } else fail(L('No tiene sentido. Prueba con otro número (lee pista.txt).', 'It makes no sense. Try another number (read pista.txt).'));
            break;
        }
        case 'launch':
        case 'abort': {
            if (s.host !== 'silo') {
                fail(L('Esa orden solo funciona dentro del silo.', 'That command only works inside the silo.'));
                break;
            }
            if (args[0]?.toUpperCase() !== CODE || !s.decoded) {
                fail(L('Código incorrecto. Primero descífralo con decrypt.', 'Wrong code. Decrypt it first.'), 8);
                break;
            }
            if ((cmd === 'launch') !== (s.role === 'skynet')) {
                fail(s.role === 'skynet' ? L('¿Anular? Skynet no se detiene.', 'Abort? Skynet does not stop.') : L('¡Eso lanzaría los misiles! Usa abort.', 'That would launch the missiles! Use abort.'), 15);
                break;
            }
            if (cmd === 'launch') s.launched = true;
            else s.aborted = true;
            say(cmd === 'launch' ? L('Secuencia de lanzamiento confirmada.', 'Launch sequence confirmed.') : L('Lanzamiento anulado. Compuertas cerradas.', 'Launch aborted. Hatches closed.'), 'good');
            fx.push(cmd === 'launch' ? 'launch' : 'abort');
            break;
        }
        case 'clear':
            fx.push('clear');
            break;
        default:
            fail(T.unknown(name));
    }
    return settle(s, out, fx);
}

// Avanza por las misiones cumplidas, también las que ya estaban hechas de antes
function settle(s, out, fx) {
    const list = MISSIONS[s.role];
    while (s.mission < list.length && list[s.mission].done(s)) {
        s.mission++;
        s.stuck = 0;
        s.trace = Math.max(0, s.trace - 4);
        if (!fx.includes('mission')) fx.push('mission');
    }
    if (s.mission >= list.length) s.outcome = 'won';
    else if (s.trace >= 100) s.outcome = 'lost';
    return { state: s, out, fx };
}

// El rival avanza con el tiempo; el reconocimiento o echar al gusano lo frenan
export function tick(state, seconds) {
    if (state.outcome) return state;
    const slow = state.units.recon || state.wormKilled ? 0.75 : 1;
    const trace = Math.min(100, state.trace + seconds * 0.17 * slow);
    return { ...state, trace, outcome: trace >= 100 ? 'lost' : null };
}

// Completa la palabra actual con Tab
const COMMANDS = ['help', 'scan', 'ssh', 'exit', 'ls', 'cat', 'ps', 'kill', 'firewall block', 'passwd', 'deploy', 'recall', 'decrypt', 'launch', 'abort', 'clear'];
export function complete(state, text) {
    if (state.awaiting) return text;
    const space = text.lastIndexOf(' ');
    if (space < 0) return COMMANDS.find((c) => c.startsWith(text.toLowerCase())) ?? text;
    const word = text.slice(space + 1).toLowerCase();
    const cmd = text.split(' ')[0];
    const pool = { ssh: Object.keys(HOSTS), scan: Object.keys(HOSTS), cat: Object.keys(FILES[state.host] ?? {}), decrypt: ['codigo.enc'], deploy: ['recon', 'hk', 'tanque'], recall: ['hk', 'tanque'] };
    const names = own(pool, cmd) ?? [];
    const found = names.find((c) => c.startsWith(word));
    return found ? text.slice(0, space + 1) + found : text;
}
