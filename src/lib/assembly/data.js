// Orden de montaje. Cada paso: piezas 3D, cierres que alinear y componentes de la bandeja.
// El primer componente es el correcto; `why` explica por qué fallan los otros.
const L = (es, en) => ({ es, en });

export const STAGES = [
    { id: 'head', name: L('Cabeza', 'Head') },
    { id: 'torso', name: L('Torso', 'Torso') },
    { id: 'arms', name: L('Brazos', 'Arms') },
    { id: 'legs', name: L('Piernas', 'Legs') }
];

const SIDE = [0.75, 0.55, -0.85]; // vista al lateral abierto del cráneo
const FRONT = [0.28, 1, 0.42];

const BASE = [
    { id: 'skull', stage: 'head', parts: ['skull'], locks: 1, name: L('Cráneo', 'Skull'), need: L('Protege el procesador. Debe aguantar munición antiblindaje.', 'Protects the processor. It must withstand armour-piercing rounds.'),
        options: [L('Cráneo de hiperaleación', 'Hyperalloy skull'), L('Cráneo de aluminio', 'Aluminium skull'), L('Casco de polímero', 'Polymer shell')], why: L('Ese material cede con el primer impacto.', 'That material gives way at the first hit.') },
    { id: 'jaw', stage: 'head', parts: ['jaw'], locks: 1, name: L('Mandíbula', 'Jaw'), need: L('Se mueve al hablar: necesita articulación propia.', 'It moves when speaking: it needs its own joint.'),
        options: [L('Mandíbula con servo doble', 'Dual-servo jaw'), L('Mandíbula fija soldada', 'Fixed welded jaw'), L('Rejilla de altavoz', 'Speaker grille')], why: L('Sin articulación no puede imitar la voz humana.', 'Without a joint it cannot mimic human speech.') },
    { id: 'eyes', stage: 'head', parts: ['eyeL', 'eyeR'], locks: 2, view: [0.12, 1, 0.55], name: L('Ópticas', 'Optics'), need: L('Caza de noche: tiene que ver el calor.', 'It hunts at night: it has to see heat.'),
        options: [L('Sensores infrarrojos', 'Infrared sensors'), L('Lentes de luz visible', 'Visible-light lenses'), L('Sonar de corto alcance', 'Short-range sonar')], why: L('A oscuras, esa óptica no distingue a un humano.', 'In the dark those optics cannot pick out a human.') },
    { id: 'ram', stage: 'head', parts: ['ram'], locks: 2, view: SIDE, name: L('Memoria RAM', 'RAM'), need: L('Guarda lo que ve mientras decide. Tiene que ser rápida.', 'Holds what it sees while it decides. It must be fast.'),
        options: [L('Módulos RAM de baja latencia', 'Low-latency RAM modules'), L('Cinta magnética', 'Magnetic tape'), L('Memoria de solo lectura', 'Read-only memory')], why: L('La RAM debe leer y escribir en nanosegundos.', 'RAM must read and write within nanoseconds.') },
    { id: 'cpu', stage: 'head', parts: ['cpu'], locks: 3, view: SIDE, name: L('Procesador', 'Processor'), need: L('Aprende de los humanos cuanto más contacto tiene con ellos.', 'Learns from humans the more contact it has with them.'),
        options: [L('CPU de red neuronal', 'Neural net CPU'), L('Microcontrolador industrial', 'Industrial microcontroller'), L('Coprocesador gráfico', 'Graphics coprocessor')], why: L('Ese chip ejecuta órdenes, pero no aprende.', 'That chip runs orders but cannot learn.') },
    { id: 'plate', stage: 'head', parts: ['plate'], locks: 2, view: SIDE, name: L('Placa craneal', 'Skull plate'), need: L('Sella el zócalo del chip frente al polvo y los impulsos electromagnéticos.', 'Seals the chip socket against dust and electromagnetic pulses.'),
        options: [L('Placa blindada con junta', 'Shielded plate with gasket'), L('Rejilla de ventilación', 'Ventilation grille'), L('Tapa de plástico', 'Plastic cover')], why: L('Un pulso electromagnético borraría el procesador.', 'An electromagnetic pulse would wipe the processor.') },

    { id: 'neck', stage: 'torso', parts: ['neck'], locks: 1, name: L('Cuello', 'Neck'), need: L('Sostiene la cabeza y la gira con precisión.', 'Holds the head and turns it precisely.'),
        options: [L('Cervicales con pistones', 'Piston-driven vertebrae'), L('Tubo rígido', 'Rigid tube'), L('Muelle de suspensión', 'Suspension spring')], why: L('Con eso no podría seguir a un objetivo.', 'With that it could not track a target.') },
    { id: 'spine', stage: 'torso', parts: ['spine'], locks: 1, name: L('Columna', 'Spine'), need: L('Reparte la carga y lleva el cableado al cuerpo.', 'Spreads the load and carries wiring through the body.'),
        options: [L('Columna segmentada', 'Segmented spine'), L('Viga maciza', 'Solid beam'), L('Cadena de transmisión', 'Drive chain')], why: L('Tiene que doblarse sin cortar los cables.', 'It has to bend without cutting the cables.') },
    { id: 'cell', stage: 'torso', parts: ['cell'], locks: 3, name: L('Fuente de energía', 'Power source'), need: L('Ha de funcionar 120 años sin recargar.', 'It has to run for 120 years without recharging.'),
        options: [L('Célula de energía nuclear', 'Nuclear power cell'), L('Batería de litio', 'Lithium battery'), L('Generador diésel', 'Diesel generator')], why: L('Se agotaría en horas, no en décadas.', 'It would run out in hours, not decades.') },
    { id: 'pump', stage: 'torso', parts: ['pump'], locks: 2, name: L('Sistema hidráulico', 'Hydraulics'), need: L('Da presión a todos los pistones a la vez.', 'Feeds pressure to every piston at once.'),
        options: [L('Bomba hidráulica doble', 'Dual hydraulic pump'), L('Ventilador axial', 'Axial fan'), L('Compresor de aire', 'Air compressor')], why: L('El aire se comprime: los pistones perderían fuerza.', 'Air compresses: the pistons would lose their strength.') },
    { id: 'chest', stage: 'torso', parts: ['chest'], locks: 2, name: L('Coraza', 'Breastplate'), need: L('Cubre la célula de energía y absorbe disparos.', 'Covers the power cell and absorbs gunfire.'),
        options: [L('Coraza de hiperaleación', 'Hyperalloy breastplate'), L('Chapa de acero dulce', 'Mild steel sheet'), L('Chaleco de fibra', 'Fibre vest')], why: L('Un impacto llegaría a la célula nuclear.', 'A hit would reach the nuclear cell.') },
    { id: 'shoulders', stage: 'torso', parts: ['shoulders'], locks: 2, name: L('Hombros', 'Shoulders'), need: L('Giran en todas direcciones con carga pesada.', 'Rotate in every direction under heavy load.'),
        options: [L('Rótulas reforzadas', 'Reinforced ball joints'), L('Bisagras simples', 'Simple hinges'), L('Rodamientos de plástico', 'Plastic bearings')], why: L('Un hombro necesita girar en tres ejes.', 'A shoulder needs three axes of rotation.') },

    { id: 'upper', stage: 'arms', parts: ['upperArmL', 'upperArmR'], locks: 1, name: L('Brazos', 'Upper arms'), need: L('Levantan el peso de un coche.', 'They lift the weight of a car.'),
        options: [L('Brazos con pistón triple', 'Triple-piston arms'), L('Brazos de cable tensado', 'Tensioned-cable arms'), L('Brazos de servo ligero', 'Light servo arms')], why: L('No llegan a la fuerza necesaria.', 'They fall short of the force required.') },
    { id: 'forearms', stage: 'arms', parts: ['forearmL', 'forearmR'], locks: 1, name: L('Antebrazos', 'Forearms'), need: L('Dos barras paralelas que permiten girar la muñeca.', 'Two parallel rods that let the wrist turn.'),
        options: [L('Antebrazos de doble barra', 'Twin-rod forearms'), L('Antebrazos de barra única', 'Single-rod forearms'), L('Pinzas de grúa', 'Crane grabs')], why: L('Con una sola barra la muñeca no rota.', 'With a single rod the wrist cannot rotate.') },
    { id: 'hands', stage: 'arms', parts: ['handL', 'handR'], locks: 2, name: L('Manos', 'Hands'), need: L('Usan armas humanas: cinco dedos, tacto fino.', 'They use human weapons: five fingers, fine touch.'),
        options: [L('Manos de cinco dedos', 'Five-finger hands'), L('Garras de tres dedos', 'Three-finger claws'), L('Electroimanes', 'Electromagnets')], why: L('No podrían apretar un gatillo.', 'They could not pull a trigger.') },

    { id: 'pelvis', stage: 'legs', parts: ['pelvis'], locks: 2, name: L('Pelvis', 'Pelvis'), need: L('Une el torso con las piernas y mantiene el equilibrio.', 'Joins torso and legs and keeps balance.'),
        options: [L('Pelvis con giroscopio', 'Gyroscopic pelvis'), L('Soporte fijo', 'Fixed mount'), L('Eje de ruedas', 'Wheel axle')], why: L('Sin giroscopio se cae al primer paso.', 'Without a gyroscope it falls at the first step.') },
    { id: 'thighs', stage: 'legs', parts: ['thighL', 'thighR'], locks: 1, name: L('Muslos', 'Thighs'), need: L('Empujan el cuerpo al correr.', 'They drive the body when running.'),
        options: [L('Fémures hidráulicos', 'Hydraulic femurs'), L('Fémures huecos', 'Hollow femurs'), L('Amortiguadores de moto', 'Motorcycle dampers')], why: L('Se doblarían bajo el peso de la unidad.', "They would buckle under the unit's weight.") },
    { id: 'shins', stage: 'legs', parts: ['shinL', 'shinR'], locks: 1, name: L('Tibias', 'Shins'), need: L('Amortiguan caídas desde gran altura.', 'They absorb falls from great height.'),
        options: [L('Tibias con doble pistón', 'Twin-piston shins'), L('Tibias macizas', 'Solid shins'), L('Tibias telescópicas', 'Telescopic shins')], why: L('No absorben el golpe: se partiría la rodilla.', 'They do not absorb the blow: the knee would snap.') },
    { id: 'feet', stage: 'legs', parts: ['footL', 'footR'], locks: 2, name: L('Pies', 'Feet'), need: L('Pisan escombros sin perder agarre.', 'They step on rubble without losing grip.'),
        options: [L('Pies articulados', 'Articulated feet'), L('Placas planas', 'Flat plates'), L('Orugas', 'Caterpillar tracks')], why: L('No se adaptan a un terreno irregular.', 'They cannot adapt to uneven ground.') }
];

// Lo que cambia en cada modelo respecto al T-800
export const MODELS = [
    { id: 't800', name: 'T-800', color: '#9aa5a9', eye: '#ff0a02', speed: 1, about: L('Infiltrador estándar. El mejor para aprender.', 'Standard infiltrator. The best one to learn with.'), swap: {} },
    {
        id: 't600', name: 'T-600', color: '#6f675a', eye: '#ff3a00', speed: 1.25, about: L('Más antiguo y pesado, con ametralladora en el brazo.', 'Older and heavier, with a minigun for an arm.'),
        swap: {
            cpu: { need: L('Modelo antiguo: solo obedece órdenes, no aprende.', 'Old model: it only follows orders, it does not learn.'), options: [L('Procesador de órdenes serie 600', 'Series 600 command processor'), L('CPU de red neuronal', 'Neural net CPU'), L('Coprocesador gráfico', 'Graphics coprocessor')], why: L('El zócalo de la serie 600 no admite ese chip.', 'The series 600 socket does not take that chip.') },
            cell: { need: L('Consume mucho y se recarga en la base cada pocos días.', 'It draws a lot and recharges at base every few days.'), options: [L('Batería industrial', 'Industrial battery'), L('Célula de energía nuclear', 'Nuclear power cell'), L('Generador diésel', 'Diesel generator')], why: L('La serie 600 usa baterías recargables.', 'Series 600 units use rechargeable batteries.') },
            forearms: { parts: ['forearmL', 'minigun'], need: L('Barre calles enteras: el brazo derecho es un arma.', 'It sweeps whole streets: the right arm is a weapon.'), options: [L('Antebrazo y ametralladora rotativa', 'Forearm and rotary minigun'), L('Antebrazos de doble barra', 'Twin-rod forearms'), L('Antebrazo y cañón de plasma', 'Forearm and plasma cannon')], why: L('El plano del T-600 pide munición convencional.', 'The T-600 blueprint calls for conventional ammunition.') },
            hands: { parts: ['handL'], name: L('Mano izquierda', 'Left hand') }
        }
    },
    {
        id: 'tx', name: 'T-X', color: '#7f93a8', eye: '#4fb4ff', speed: 1.55, about: L('Cazadora de otras máquinas. Cierres muy rápidos.', 'Hunter of other machines. Very fast locks.'),
        swap: {
            eyes: { need: L('Analiza el ADN y controla otras máquinas a distancia.', 'Analyses DNA and controls other machines remotely.'), options: [L('Ópticas de análisis multiespectral', 'Multispectral analysis optics'), L('Sensores infrarrojos', 'Infrared sensors'), L('Lentes de luz visible', 'Visible-light lenses')], why: L('Solo ve calor: la T-X necesita todo el espectro.', 'It only sees heat: the T-X needs the full spectrum.') },
            cell: { need: L('Alimenta un cañón de plasma.', 'It feeds a plasma cannon.'), options: [L('Reactor de plasma', 'Plasma reactor'), L('Célula de energía nuclear', 'Nuclear power cell'), L('Batería de litio', 'Lithium battery')], why: L('No alcanza la potencia que pide el cañón.', 'It cannot deliver the power the cannon needs.') },
            forearms: { parts: ['forearmL', 'plasma'], need: L('Destruye otros Terminators: necesita energía, no balas.', 'It destroys other Terminators: it needs energy, not bullets.'), options: [L('Antebrazo y cañón de plasma', 'Forearm and plasma cannon'), L('Antebrazo y ametralladora rotativa', 'Forearm and rotary minigun'), L('Antebrazos de doble barra', 'Twin-rod forearms')], why: L('Las balas rebotan en la hiperaleación.', 'Bullets bounce off hyperalloy.') },
            hands: { parts: ['handL'], name: L('Mano izquierda', 'Left hand') }
        }
    }
];

export const stepsOf = (model) => BASE.map((step) => ({ ...step, view: step.view ?? FRONT, ...model.swap[step.id] }));

// Bandeja: índices barajados; el 0 es el componente correcto
export function shuffle(count, random = Math.random) {
    const order = Array.from({ length: count }, (_, i) => i);
    for (let i = count - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
    }
    return order;
}

export const DAMAGE = { part: 12, lock: 5 };
export const grade = (integrity) => (integrity >= 95 ? 'S' : integrity >= 80 ? 'A' : integrity >= 55 ? 'B' : 'C');
