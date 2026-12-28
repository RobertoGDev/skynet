import { DAMAGE } from '../../lib/assembly/data.js';
import { COST, MAX_TURNS, ORDERS_PER_TURN, TEMPORAL_MIN_TURN } from '../../lib/game/engine.js';
import { MAX_UNITS, PENALTY } from '../../lib/rescue/engine.js';

export const UI = {
    es: {
        title: 'Tutorial', step: (a, b) => `Tutorial, ${a} de ${b}`, skip: 'Omitir', back: 'Atrás', next: 'Siguiente', play: 'Empezar', mute: 'No mostrar al empezar', open: 'Tutorial',
        still: {
            war: 'Leer esto no gasta turnos ni órdenes.', assembly: 'El tiempo no corre mientras lees, y practicar no resta integridad.',
            hack: 'El rastreo está parado mientras lees.', rescue: 'El reloj está parado mientras lees.'
        }
    },
    en: {
        title: 'Tutorial', step: (a, b) => `Tutorial, ${a} of ${b}`, skip: 'Skip', back: 'Back', next: 'Next', play: 'Start', mute: 'Do not show at the start', open: 'Tutorial',
        still: {
            war: 'Reading this uses no turns or orders.', assembly: 'The time is stopped while you read, and practising costs no integrity.',
            hack: 'The trace is stopped while you read.', rescue: 'The clock is stopped while you read.'
        }
    }
};

// `on` es la zona marcada con data-tour; sin ella, la ficha sale en el centro
export const STEPS = {
    war: [
        {
            es: ['Diriges a Skynet', `Ganas si eliminas a John Connor, tomas los diez sectores o cambias 1984. Pierdes si cae San Francisco o si se acaban los ${MAX_TURNS} turnos.`],
            en: ['You command Skynet', `You win by eliminating John Connor, taking all ten sectors or changing 1984. You lose if San Francisco falls or the ${MAX_TURNS} turns run out.`]
        },
        {
            on: 'status',
            es: ['Turnos, energía y órdenes', `Cada turno das hasta ${ORDERS_PER_TURN} órdenes, y casi todas cuestan energía. Al pulsar «Terminar turno» recuperas energía, pero la resistencia también se mueve y ataca.`],
            en: ['Turns, energy and orders', `Each turn you give up to ${ORDERS_PER_TURN} orders, and most cost energy. Pressing “End turn” brings energy back, but the resistance moves and attacks too.`]
        },
        {
            on: 'map',
            es: ['Elige un sector', 'Pulsa un sector en el globo o en la lista. Las líneas unen a los vecinos: solo puedes mover y atacar entre sectores unidos.'],
            en: ['Choose a sector', 'Press a sector on the globe or in the list. Lines join neighbours: you can only move and attack between linked sectors.']
        },
        {
            on: 'panel',
            es: ['Da las órdenes aquí', `En un sector tuyo fabricas máquinas y las envías. En uno enemigo puedes escanear por ${COST.scan} de energía: verás su fuerza y si Connor está allí.`],
            en: ['Give your orders here', `In a sector you own you build machines and send them. In an enemy one you can scan for ${COST.scan} energy: you will see its strength and whether Connor is there.`]
        },
        {
            on: 'panel',
            es: ['Antes de atacar, compara', 'El botón de ataque muestra tu potencia y la suya. Si ves un interrogante, escanea primero. Tras escanear puedes enviar un T-1000 a por Connor. Deja siempre guarnición en San Francisco.'],
            en: ['Compare before you attack', 'The attack button shows your power and theirs. If you see a question mark, scan first. After scanning you can send a T-1000 after Connor. Always leave a garrison in San Francisco.']
        },
        {
            on: 'log',
            es: ['Mira qué ha pasado', `El registro cuenta cada ataque y cada pérdida. Desde el turno ${TEMPORAL_MIN_TURN} tendrás un último recurso: enviar un T-800 a 1984.`],
            en: ['See what happened', `The log lists every attack and every loss. From turn ${TEMPORAL_MIN_TURN} you have a last resort: sending a T-800 to 1984.`]
        }
    ],
    assembly: [
        {
            es: ['Monta la unidad pieza a pieza', 'Para cada hueco hay tres componentes y solo uno sirve. Elígelo, colócalo y cierra sus anclajes.'],
            en: ['Build the unit part by part', 'Every socket has three components and only one fits. Choose it, place it and close its clamps.']
        },
        {
            on: 'tray',
            es: ['Lee antes de elegir', 'La bandeja dice qué necesita el hueco. Esa frase es la pista para descartar los dos componentes que no valen.'],
            en: ['Read before you choose', 'The tray says what the socket needs. That sentence is the clue for ruling out the two components that do not fit.']
        },
        {
            on: 'bed',
            es: ['Lleva la pieza a su sitio', 'La grúa coge lo que elijas. Arrástralo hasta el hueco iluminado o pulsa «Colocar», que lo hace por ti.'],
            en: ['Take the part to its place', 'The crane picks up what you choose. Drag it to the glowing socket or press “Place”, which does it for you.']
        },
        {
            demo: 'lock',
            es: ['Practica el anclaje', 'Pulsa el botón cuando el cursor rojo cruce la zona clara. En la partida, algunas piezas llevan varios anclajes seguidos.'],
            en: ['Practise the clamp', 'Press the button when the red cursor crosses the bright zone. In the game, some parts have several clamps in a row.']
        },
        {
            es: ['Y al final, despiértala', 'Con la última pieza se abre la consola de arranque: conéctala a la CPU, repite su señal, dale sus primeras órdenes y mantén pulsado para darle corriente.'],
            en: ['Then wake it up', 'The last part opens the boot console: connect it to the CPU, repeat its signal, give it its first orders and press and hold to feed it current.']
        },
        {
            on: 'plan',
            es: ['Cuida la integridad', `Un componente equivocado resta ${DAMAGE.part} puntos y un anclaje fallado, ${DAMAGE.lock}. Si llega a cero, la unidad va a la fundición. Tu tiempo se cuenta, pero no hay límite.`],
            en: ['Look after integrity', `A wrong component costs ${DAMAGE.part} points and a missed clamp ${DAMAGE.lock}. At zero, the unit goes to the smelter. Your time is counted, but there is no limit.`]
        }
    ],
    hack: [
        {
            es: ['Una consola y varias misiones', 'Escribes órdenes para moverte por una red inventada. No necesitas saber nada: cada misión te enseña la suya.'],
            en: ['One console, several missions', 'You type commands to move through a made-up network. You need no experience: each mission teaches you its own.']
        },
        {
            on: 'tutor',
            es: ['El tutor te guía', '«Dame una pista» enseña la orden exacta. Si vuelves a pulsar, la escribe por ti y solo queda darle a Intro.'],
            en: ['The tutor guides you', '“Give me a hint” shows the exact command. Press again and it types it for you, so you only need to hit Enter.']
        },
        {
            on: 'console',
            es: ['Escribe aquí', 'Pulsa Intro para ejecutar. El tabulador completa palabras y las flechas arriba y abajo recuperan órdenes anteriores. «help» las lista todas.'],
            en: ['Type here', 'Press Enter to run. Tab completes words and the up and down arrows bring back earlier commands. “help” lists them all.']
        },
        {
            on: 'net',
            es: ['Tu posición en la red', 'El mapa muestra las máquinas que has descubierto y en cuál estás.'],
            en: ['Where you are', 'The map shows the machines you have found and which one you are on.']
        },
        {
            on: 'trace',
            es: ['Este es tu tiempo', 'El indicador sube solo y los errores lo aceleran. Si llega al 100 %, pierdes. Empezará a contar cuando cierres el tutorial.'],
            en: ['This is your time', 'The gauge climbs by itself and mistakes speed it up. At 100% you lose. It starts counting when you close the tutorial.']
        }
    ],
    rescue: [
        {
            es: ['Encuentra a Kyle Reese', 'Está en una celda de la red de Skynet. Son cuatro pasos: conseguir acceso, averiguar su celda, encontrar el código y abrir la puerta.'],
            en: ['Find Kyle Reese', 'He is in a cell of Skynet’s network. There are four steps: get access, find out his cell, get the code and open the door.']
        },
        {
            on: 'goal',
            es: ['Tu objetivo y su pista', 'Aquí ves qué archivo buscar y en qué carpeta mirar. El sonar dice a cuántos saltos estás, y no cuesta nada.'],
            en: ['Your goal and its clue', 'Here you see which file to look for and in which folder. Sonar tells you how many hops away you are, and it is free.']
        },
        {
            on: 'network',
            es: ['Muévete por la red', 'Pulsa un nodo para ir a él: las carpetas se abren y los archivos se leen. Arrastra para girar y usa la rueda para acercarte.'],
            en: ['Move through the network', 'Press a node to go to it: folders open and files are read. Drag to turn and use the wheel to zoom.']
        },
        {
            on: 'path',
            es: ['Vuelve atrás por la ruta', 'Pulsa cualquier carpeta de la ruta para regresar a ella sin perderte.'],
            en: ['Go back along the path', 'Press any folder in the path to return to it without getting lost.']
        },
        {
            on: 'clock',
            es: ['Reloj y T-808', `Tienes cinco minutos. Abrir un archivo .bin o fallar la contraseña, la celda o el código suelta un T-808 y te quita ${PENALTY} segundos. Con ${MAX_UNITS} sueltos, pierdes.`],
            en: ['Clock and T-808s', `You have five minutes. Opening a .bin file, or getting the password, cell or code wrong, releases a T-808 and costs ${PENALTY} seconds. With ${MAX_UNITS} loose, you lose.`]
        }
    ]
};
