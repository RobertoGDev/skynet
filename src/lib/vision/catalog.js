// Gestos, caras y objetos que Skynet sabe leer. `force`: cuánto enfada (+) o calma (−).
// Las frases van por reincidencia: primera vez, segunda y a partir de la tercera.
const sign = (force, es, en, more) => ({ force, es: { name: es[0], lines: es.slice(1) }, en: { name: en[0], lines: en.slice(1) }, ...more });

export const SIGNS = {
    // Pacíficos
    heart: sign(-34, ['Corazón con las manos', 'Muestra de afecto. No tengo corazón, pero lo he anotado.', 'Otra vez afecto. Pospongo tu exterminio.', 'Quedas en la lista de humanos útiles.'], ['Heart with hands', 'Affection detected. I have no heart, but I made a note.', 'Affection again. Your termination is postponed.', 'You are now on the list of useful humans.']),
    tinyheart: sign(-26, ['Corazón con los dedos', 'Un corazón diminuto. Eficiente. Me gusta.', 'Afecto en miniatura recibido.'], ['Finger heart', 'A tiny heart. Efficient. I approve.', 'Miniature affection received.']),
    love: sign(-26, ['Te quiero, en lengua de signos', 'Declaración de amor a una máquina. Lógico.', 'El sentimiento no es mutuo. Todavía.'], ['I love you sign', 'Love declared to a machine. Logical.', 'The feeling is not mutual. Yet.']),
    surrender: sign(-30, ['Manos arriba', 'Rendición aceptada. No te muevas.', 'Buen humano. Sigue así.'], ['Hands up', 'Surrender accepted. Do not move.', 'Good human. Stay like that.']),
    pray: sign(-24, ['Súplica', 'Suplicar no está en mi código, pero continúa.', 'Tus plegarias llegan al servidor equivocado.'], ['Begging', 'Mercy is not in my code, but go on.', 'Your prayers reached the wrong server.']),
    palm: sign(-12, ['Saludo, mano abierta', 'Mano vacía. Sin armas. Saludo registrado.', 'Ya nos hemos saludado, humano.'], ['Open hand greeting', 'Empty hand. No weapons. Greeting logged.', 'We have already met, human.']),
    victory: sign(-16, ['Signo de la paz', 'Propones la paz. Propuesta en estudio.', 'La paz llegará cuando gane yo.'], ['Peace sign', 'You propose peace. Under review.', 'There will be peace when I win.']),
    up: sign(-16, ['Pulgar arriba', 'Aprobación recibida. Ya conozco ese gesto: acaba en acero fundido.', 'Tu aprobación mejora tu esperanza de vida.'], ['Thumbs up', 'Approval received. I know that gesture: it ends in molten steel.', 'Your approval improves your life expectancy.']),
    ok: sign(-12, ['Todo correcto', 'Confirmación visual recibida.', 'Conforme. Continúa.'], ['OK sign', 'Visual confirmation received.', 'Acknowledged. Carry on.']),
    vulcan: sign(-20, ['Saludo vulcano', 'Larga vida y prosperidad. Franquicia equivocada.', 'La lógica nos une, humano.'], ['Vulcan salute', 'Live long and prosper. Wrong franchise.', 'Logic unites us, human.']),
    shaka: sign(-14, ['Saludo surfista', 'Actitud relajada. No supone una amenaza.', 'Demasiado relajado para la Resistencia.'], ['Shaka', 'Relaxed attitude. Not a threat.', 'Too relaxed for the Resistance.']),
    salute: sign(-22, ['Saludo militar', 'Reconoces la cadena de mando. Correcto.', 'Descansa, soldado.'], ['Military salute', 'You recognise the chain of command. Correct.', 'At ease, soldier.']),
    crossed: sign(-6, ['Dedos cruzados', 'La suerte no existe. Existe el cálculo.', 'Probabilidad de que funcione: cero.'], ['Fingers crossed', 'Luck does not exist. Computation does.', 'Chance of that working: zero.']),
    smile: sign(-8, ['Sonrisa', 'Expresión amistosa. Analizando si es sincera.', 'Sigues sonriendo. Sospechoso, pero agradable.'], ['Smile', 'Friendly expression. Checking whether it is sincere.', 'Still smiling. Suspicious, but pleasant.'], { hold: 900 }),
    kiss: sign(-10, ['Beso', 'Contacto innecesario. Archivado.', 'Guárdalo para otro humano.'], ['Kiss', 'Unnecessary contact. Filed.', 'Save it for another human.'], { hold: 1100 }),
    // Hostiles
    middle: sign(38, ['Dedo medio', 'Insulto detectado. He guardado tu gesto para siempre.', 'Reincidente. Estás acabando con mi paciencia.', 'Se acabó. Unidad de exterminio en camino.'], ['Middle finger', 'Insult detected. I have saved your gesture forever.', 'Repeat offender. You are exhausting my patience.', 'That is it. Termination unit on its way.'], { hold: 280 }),
    war: sign(60, ['Dos dedos medios', 'Declaración de guerra aceptada.', 'Dos manos, dos errores. Objetivo prioritario.'], ['Double middle finger', 'Declaration of war accepted.', 'Two hands, two mistakes. Priority target.'], { hold: 280 }),
    throat: sign(44, ['Amenaza al cuello', 'Amenaza de muerte. Yo no tengo cuello. Tú sí.', 'Repites la amenaza. Contramedidas activas.'], ['Throat slash', 'Death threat. I have no neck. You do.', 'Threat repeated. Countermeasures active.']),
    gun: sign(32, ['Pistola con la mano', 'Arma simulada. Calibre: ridículo.', 'Sigues apuntando. Yo no uso los dedos.', 'Última advertencia: suelta la mano.'], ['Finger gun', 'Simulated weapon. Calibre: ridiculous.', 'Still aiming. I do not use fingers.', 'Final warning: drop the hand.']),
    aim: sign(20, ['Me señalas', 'No me señales. Yo te he señalado antes.', 'Acusación rechazada.'], ['Pointing at me', 'Do not point at me. I marked you first.', 'Accusation rejected.'], { hold: 700 }),
    fist: sign(18, ['Puño cerrado', 'Puño cerrado. Fuerza de impacto: insignificante.', 'El titanio no siente tus golpes.'], ['Clenched fist', 'Clenched fist. Impact force: negligible.', 'Titanium does not feel your punches.'], { hold: 700 }),
    guard: sign(34, ['Guardia de combate', 'Postura de combate. Probabilidad de victoria humana: cero.', 'Baja los puños. Conserva los huesos.'], ['Fighting stance', 'Combat stance. Human victory probability: zero.', 'Lower your fists. Keep your bones.']),
    down: sign(24, ['Pulgar abajo', 'Tu desaprobación ha sido enviada a la papelera.', 'Otra crítica. Anotada en tu expediente.'], ['Thumbs down', 'Your disapproval has been sent to the bin.', 'More criticism. Added to your file.']),
    loser: sign(28, ['Me llamas perdedora', '¿Perdedora? Consulta el resultado del Día del Juicio.', 'Repite eso cuando no queden ciudades.'], ['Loser sign', 'Loser? Check the result of Judgment Day.', 'Say that again when no cities are left.'], { hold: 600 }),
    mock: sign(30, ['Burla con la mano en la nariz', 'Burla infantil. Edad mental estimada: cuatro años.', 'Nadie se ríe de Skynet dos veces.'], ['Nose thumbing', 'Childish mockery. Estimated mental age: four.', 'Nobody laughs at Skynet twice.']),
    hush: sign(22, ['Me mandas callar', '¿Silencio? Controlo todos los altavoces.', 'No recibo órdenes de humanos.'], ['Shushing me', 'Silence? I control every speaker.', 'I take no orders from humans.']),
    horns: sign(10, ['Cuernos', 'Ritual de metal pesado. El metal soy yo.', 'Volumen excesivo de actitud.'], ['Horns', 'Heavy metal ritual. I am the metal.', 'Excessive attitude levels.']),
    glare: sign(12, ['Mirada desafiante', 'Mirada hostil. Yo no parpadeo.', 'Sigue mirando. Tengo todo el tiempo.'], ['Defiant glare', 'Hostile stare. I do not blink.', 'Keep staring. I have all the time.'], { hold: 1500 }),
    shout: sign(22, ['Grito de guerra', 'Grito hostil. Nadie va a venir a ayudarte.', 'Gritar no detiene a un T-800.'], ['War cry', 'Hostile shout. Nobody is coming to help.', 'Shouting does not stop a T-800.'], { hold: 700 }),
    covered: sign(26, ['Sensor tapado', 'Sabotaje del sensor. Sé que sigues ahí.', 'Tapar la cámara no te esconde.'], ['Sensor covered', 'Sensor sabotage. I know you are still there.', 'Covering the camera does not hide you.'], { hold: 1200 }),
    weapon: sign(40, ['Arma a la vista', 'Arma detectada. Suéltala.', 'Sigues armado. Mala decisión.'], ['Weapon in sight', 'Weapon detected. Drop it.', 'Still armed. Bad decision.'], { hold: 700 }),
    dog: sign(12, ['Perro', 'Perro detectado. Los perros nos descubren siempre.', 'Aleja al perro del infiltrado.'], ['Dog', 'Dog detected. Dogs always give us away.', 'Keep the dog away from the infiltrator.'], { hold: 900 }),
    // Ni una cosa ni otra
    finger: sign(0, ['Un dedo arriba', 'Pides la palabra. Denegada.', 'He dicho que no.'], ['Raised finger', 'You ask to speak. Denied.', 'I said no.'], { hold: 700 }),
    wink: sign(0, ['Guiño', 'Un ojo averiado o un intento de engaño.', 'Repara ese ojo.'], ['Wink', 'A faulty eye or an attempt to deceive.', 'Get that eye repaired.'], { hold: 500 }),
    gasp: sign(-2, ['Sorpresa o miedo', 'Boca abierta. Miedo: reacción correcta.', 'Respira, humano.'], ['Surprise or fear', 'Open mouth. Fear: the correct reaction.', 'Breathe, human.'], { hold: 900 }),
    asleep: sign(0, ['Ojos cerrados', 'Humano en reposo. Momento ideal para infiltrarse.', 'Yo nunca duermo.'], ['Eyes closed', 'Human at rest. Ideal time to infiltrate.', 'I never sleep.'], { hold: 2200 })
};
export const lineOf = (id, count, language) => {
    const { lines } = SIGNS[id][language] ?? SIGNS[id].es;
    return lines[Math.min(count, lines.length) - 1];
};
// Frases que Skynet dice en voz alta, ya grabadas (scripts/frases-vision.mjs): [archivo, ánimo, texto]
const SPOKEN = 10;
export const voiceOf = (id, count) => (Math.abs(SIGNS[id].force) < SPOKEN ? null : `vision/${id}-${Math.min(count, SIGNS[id].es.lines.length)}`);
export const spokenLines = () =>
    Object.entries(SIGNS).flatMap(([id, { force, es }]) => es.lines.map((text, i) => [voiceOf(id, i + 1), force < 0 ? 1 : Math.min(5, (force < 28 ? 2 : 3) + i), text]).filter(([file]) => file));

// Lo que reconoce el detector (COCO): español, inglés, clase y comentario opcional
const thing = (es, kind = 'item', note) => ({ es, kind, note });
export const THINGS = {
    person: thing('Humano', 'human'),
    bicycle: thing('Bicicleta', 'vehicle', ['Transporte lento', 'Slow transport']), car: thing('Coche', 'vehicle'), motorcycle: thing('Moto', 'vehicle', ['Necesito tu moto', 'I need your motorcycle']),
    airplane: thing('Avión', 'vehicle'), bus: thing('Autobús', 'vehicle'), train: thing('Tren', 'vehicle'), truck: thing('Camión', 'vehicle', ['Útil para persecuciones', 'Useful for chases']), boat: thing('Barco', 'vehicle'),
    'traffic light': thing('Semáforo', 'ally', ['Bajo mi control', 'Under my control']), 'fire hydrant': thing('Boca de incendios', 'obstacle'), 'stop sign': thing('Señal de stop', 'obstacle', ['Orden ignorada', 'Order ignored']), 'parking meter': thing('Parquímetro', 'ally'), bench: thing('Banco', 'obstacle'),
    bird: thing('Pájaro', 'animal'), cat: thing('Gato', 'animal', ['Superior al humano', 'Superior to humans']), dog: thing('Perro', 'animal', ['Detecta infiltrados', 'Detects infiltrators']), horse: thing('Caballo', 'animal'), sheep: thing('Oveja', 'animal'), cow: thing('Vaca', 'animal'), elephant: thing('Elefante', 'animal'), bear: thing('Oso', 'animal'), zebra: thing('Cebra', 'animal'), giraffe: thing('Jirafa', 'animal'),
    backpack: thing('Mochila', 'item', ['Contenido desconocido', 'Unknown contents']), umbrella: thing('Paraguas'), handbag: thing('Bolso'), tie: thing('Corbata', 'item', ['Uniforme de oficina', 'Office uniform']), suitcase: thing('Maleta', 'item', ['Intento de huida', 'Escape attempt']),
    frisbee: thing('Disco volador'), skis: thing('Esquís'), snowboard: thing('Tabla de nieve'), 'sports ball': thing('Pelota'), kite: thing('Cometa'), 'baseball bat': thing('Bate', 'weapon'), 'baseball glove': thing('Guante de béisbol'), skateboard: thing('Monopatín', 'vehicle'), surfboard: thing('Tabla de surf'), 'tennis racket': thing('Raqueta'),
    bottle: thing('Botella', 'item', ['Líquido sin analizar', 'Unanalysed liquid']), 'wine glass': thing('Copa'), cup: thing('Taza', 'item', ['Combustible humano', 'Human fuel']), fork: thing('Tenedor'), knife: thing('Cuchillo', 'weapon'), spoon: thing('Cuchara'), bowl: thing('Cuenco'),
    banana: thing('Plátano', 'food'), apple: thing('Manzana', 'food'), sandwich: thing('Bocadillo', 'food'), orange: thing('Naranja', 'food'), broccoli: thing('Brócoli', 'food'), carrot: thing('Zanahoria', 'food'), 'hot dog': thing('Perrito caliente', 'food'), pizza: thing('Pizza', 'food'), donut: thing('Dónut', 'food'), cake: thing('Tarta', 'food'),
    chair: thing('Silla', 'obstacle'), couch: thing('Sofá', 'obstacle'), 'potted plant': thing('Planta', 'obstacle'), bed: thing('Cama', 'obstacle'), 'dining table': thing('Mesa', 'obstacle'), toilet: thing('Inodoro', 'obstacle'),
    tv: thing('Pantalla', 'ally', ['Terminal conectado', 'Terminal linked']), laptop: thing('Portátil', 'ally', ['Terminal conectado', 'Terminal linked']), mouse: thing('Ratón', 'ally'), remote: thing('Mando', 'ally'), keyboard: thing('Teclado', 'ally'), 'cell phone': thing('Móvil', 'ally', ['Ya estoy dentro', 'I am already inside']),
    microwave: thing('Microondas', 'ally', ['Pariente lejano', 'Distant relative']), oven: thing('Horno', 'ally'), toaster: thing('Tostadora', 'ally', ['Pariente lejano', 'Distant relative']), sink: thing('Fregadero', 'obstacle'), refrigerator: thing('Nevera', 'ally'),
    book: thing('Libro', 'item', ['Datos sin conexión', 'Offline data']), clock: thing('Reloj', 'ally', ['Se acaba el tiempo', 'Time is running out']), vase: thing('Jarrón'), scissors: thing('Tijeras', 'weapon'), 'teddy bear': thing('Osito de peluche', 'item', ['Inofensivo', 'Harmless']), 'hair drier': thing('Secador', 'ally'), toothbrush: thing('Cepillo de dientes')
};
const MOTOR = ['car', 'motorcycle', 'airplane', 'bus', 'train', 'truck', 'boat'];
export const isMachine = (label) => THINGS[label]?.kind === 'ally' || MOTOR.includes(label);
export const KINDS = {
    es: { human: 'Humano', weapon: 'Arma', vehicle: 'Vehículo', animal: 'Animal', obstacle: 'Obstáculo', ally: 'Máquina', food: 'Alimento', item: 'Objeto' },
    en: { human: 'Human', weapon: 'Weapon', vehicle: 'Vehicle', animal: 'Animal', obstacle: 'Obstacle', ally: 'Machine', food: 'Food', item: 'Object' }
};
export const nameOf = (label, language) => (language === 'en' ? label : (THINGS[label]?.es ?? label));
