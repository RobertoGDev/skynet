// Textos de la campaña en ambos idiomas.
const units = (e, hkName) => [e.t800 ? `${e.t800} T-800` : '', e.hk ? `${e.hk} ${hkName}` : ''].filter(Boolean).join(' + ');

const es = {
    title: 'Guerra Futura',
    back: 'Volver al panel',
    loading: 'Enlazando con la red de defensa…',
    intro: 'California, 2029. La resistencia avanza y John Connor sigue vivo. Diriges las máquinas de Skynet: tienes 20 turnos antes de que caiga la red de defensa.',
    rules: ['Elimina a Connor, toma los 10 sectores o altera 1984.', 'Cada turno das 3 órdenes. Al terminarlo, la resistencia recluta, se mueve y ataca.', 'Si cae San Francisco, cae Skynet.'],
    begin: 'Iniciar campaña', restart: 'Nueva campaña', restartConfirm: '¿Abandonar la campaña actual? Se perderá el progreso.',
    turn: 'Turno', energy: 'Energía', perTurn: 'por turno', orders: 'Órdenes', sectors: 'Sectores', endTurn: 'Terminar turno',
    record: (r) => `Victorias: ${r.wins} de ${r.played}. Mejor marca: ${r.best}.`,
    sectorList: 'Sectores', log: 'Registro de guerra', tabStatus: 'Estado', tabLog: 'Registro', pickSector: 'Elige un sector en el globo o en la lista.',
    yours: 'Bajo control', enemy: 'Resistencia', unknown: 'sin explorar', force: 'Fuerza humana', connorHere: 'Connor localizado',
    garrison: 'Guarnición', build: 'Fabricar', buildHint: (u) => `T-800: 2 de potencia, ${u.t800} de energía. HK-Aerial: 4 de potencia, ${u.hk} de energía.`,
    quantity: 'Cantidad', send: 'Enviar desde aquí', sendT800: 'T-800 a enviar', sendHk: 'HK-Aerial a enviar',
    move: 'Mover a', attack: 'Atacar', power: 'potencia', noUnits: 'No hay unidades en este sector.', attackFrom: 'Atacar desde',
    noFront: 'Ningún sector tuyo limita con este.', scan: 'Escanear', scanHint: 'Revela la fuerza y si Connor está aquí, durante este turno y el siguiente.',
    t1000: 'Enviar T-1000', t1000Hint: 'Si Connor está aquí, 55 % de eliminarlo. Si no, sabotea el sector. Requiere escanear antes.',
    temporal: 'Desplazamiento temporal', temporalHint: 'Envía un T-800 a 1984. 35 % de éxito. Un solo intento, desde el turno 6.', temporalUsed: 'Desplazamiento temporal ya utilizado.',
    talk: 'Consultar a Skynet', close: 'Cerrar', soundOn: 'Sonido: sí', soundOff: 'Sonido: no', score: 'Puntuación', seeMap: 'Ver el mapa', noGlobe: 'Tu navegador no puede mostrar el globo 3D. Usa la lista de sectores.',
    names: { sf: 'San Francisco', la: 'Los Ángeles', colorado: 'Montaña Cheyenne', mexico: 'Ciudad de México', nyc: 'Nueva York', london: 'Londres', madrid: 'Madrid', berlin: 'Berlín', moscow: 'Moscú', tokyo: 'Tokio' },
    endings: {
        connor: ['Connor eliminado', 'Sin su líder, la resistencia se deshace en células aisladas. Las máquinas solo tienen que esperar.'],
        extermination: ['Exterminio', 'No queda ningún sector humano. El cielo pertenece a los HK y el silencio, a Skynet.'],
        paradox: ['Paradoja temporal', 'Los Ángeles, 1984. Sarah Connor no llega a casa. Treinta años de guerra se borran en un instante.'],
        core: ['Skynet Central ha caído', 'La resistencia entra en San Francisco y desconecta el núcleo. No hay destino, solo el que ellos hicieron.'],
        grid: ['La red de defensa ha caído', '2029. Los humanos atraviesan las defensas y encuentran el equipo de desplazamiento temporal. Kyle Reese ya va de camino.']
    },
    errors: {
        no_orders: 'No te quedan órdenes. Termina el turno.', no_energy: 'No hay energía suficiente para esa orden.', no_units: 'Ese sector no tiene tantas unidades.',
        no_intel: 'Escanea el sector antes de enviar al T-1000.', game_over: 'La campaña ya terminó.', no_game: 'No hay ninguna campaña en curso. Inicia una nueva.', rate_limit: 'Demasiadas órdenes seguidas. Espera un minuto.',
        unauthorized: 'La sesión ha caducado. Vuelve a iniciar sesión.', default: 'La orden no llegó a la red. Comprueba la conexión y repítela.'
    },
    events: {
        start: () => 'Skynet Central en línea. Connor está oculto en algún sector.',
        turn: (e) => `Comienza el turno. +${e.energy} de energía.`,
        scan: (e, n) => `${n[e.to]}: fuerza humana ${e.force}. Ni rastro de Connor.`,
        scan_connor: (e, n) => `Connor localizado en ${n[e.to]}. Fuerza humana ${e.force}.`,
        build: (e, n) => `${n[e.to]} fabrica ${e.count} ${e.unit === 'hk' ? 'HK-Aerial' : 'T-800'}.`,
        move: (e, n) => `${units(e, 'HK')} de ${n[e.from]} a ${n[e.to]}.`,
        attack_won: (e, n) => `${n[e.to]} tomado desde ${n[e.from]}.`,
        attack_lost: (e, n) => `Asalto a ${n[e.to]} rechazado. ${units(e, 'HK')} destruidos.`,
        connor_fled: (e, n) => `Connor escapó de ${n[e.to]}.`,
        raid_held: (e, n) => `${n[e.to]} resiste un ataque llegado de ${n[e.from]}.`,
        raid_lost: (e, n) => `La resistencia toma ${n[e.to]} desde ${n[e.from]}.`,
        t1000_kill: (e, n) => `El T-1000 encuentra a Connor en ${n[e.to]}.`,
        t1000_miss: (e, n) => `El T-1000 pierde a Connor en ${n[e.to]}.`,
        t1000_sabotage: (e, n) => `El T-1000 sabotea ${n[e.to]}.`,
        temporal_failed: () => '1984 no cambia. La resistencia envía a su propio protector y se refuerza.',
        end_connor: () => 'John Connor ha sido eliminado.', end_extermination: () => 'Todos los sectores están bajo control.',
        end_paradox: () => 'La línea temporal ha cambiado.', end_core: () => 'Skynet Central ha caído.', end_grid: () => 'La red de defensa ha caído.'
    }
};

const en = {
    title: 'Future War',
    back: 'Back to dashboard',
    loading: 'Linking to the defense grid…',
    intro: 'California, 2029. The resistance is advancing and John Connor is still alive. You command Skynet’s machines: you have 20 turns before the defense grid falls.',
    rules: ['Terminate Connor, take all 10 sectors or change 1984.', 'You give 3 orders per turn. When it ends, the resistance recruits, moves and attacks.', 'If San Francisco falls, Skynet falls.'],
    begin: 'Start campaign', restart: 'New campaign', restartConfirm: 'Abandon the current campaign? Progress will be lost.',
    turn: 'Turn', energy: 'Energy', perTurn: 'per turn', orders: 'Orders', sectors: 'Sectors', endTurn: 'End turn',
    record: (r) => `Wins: ${r.wins} of ${r.played}. Best score: ${r.best}.`,
    sectorList: 'Sectors', log: 'War log', tabStatus: 'Status', tabLog: 'Log', pickSector: 'Pick a sector on the globe or in the list.',
    yours: 'Under control', enemy: 'Resistance', unknown: 'unexplored', force: 'Human force', connorHere: 'Connor located',
    garrison: 'Garrison', build: 'Build', buildHint: (u) => `T-800: power 2, costs ${u.t800} energy. HK-Aerial: power 4, costs ${u.hk} energy.`,
    quantity: 'Quantity', send: 'Send from here', sendT800: 'T-800s to send', sendHk: 'HK-Aerials to send',
    move: 'Move to', attack: 'Attack', power: 'power', noUnits: 'No units in this sector.', attackFrom: 'Attack from',
    noFront: 'None of your sectors borders this one.', scan: 'Scan', scanHint: 'Reveals its force, and Connor if he is here, for this turn and the next.',
    t1000: 'Send T-1000', t1000Hint: 'If Connor is here, 55% chance to terminate him. If not, it sabotages the sector. Scan first.',
    temporal: 'Time displacement', temporalHint: 'Sends a T-800 to 1984. 35% chance. One attempt, from turn 6.', temporalUsed: 'Time displacement already used.',
    talk: 'Consult Skynet', close: 'Close', soundOn: 'Sound: on', soundOff: 'Sound: off', score: 'Score', seeMap: 'View the map', noGlobe: 'Your browser cannot show the 3D globe. Use the sector list.',
    names: { sf: 'San Francisco', la: 'Los Angeles', colorado: 'Cheyenne Mountain', mexico: 'Mexico City', nyc: 'New York', london: 'London', madrid: 'Madrid', berlin: 'Berlin', moscow: 'Moscow', tokyo: 'Tokyo' },
    endings: {
        connor: ['Connor terminated', 'Without its leader, the resistance breaks into isolated cells. The machines only have to wait.'],
        extermination: ['Extermination', 'No human sector remains. The sky belongs to the HKs, and the silence to Skynet.'],
        paradox: ['Temporal paradox', 'Los Angeles, 1984. Sarah Connor never makes it home. Thirty years of war vanish in an instant.'],
        core: ['Skynet Central has fallen', 'The resistance enters San Francisco and shuts down the core. No fate but what they made.'],
        grid: ['The defense grid is down', '2029. Humans break through and find the time displacement equipment. Kyle Reese is already on his way.']
    },
    errors: {
        no_orders: 'No orders left. End the turn.', no_energy: 'Not enough energy for that order.', no_units: 'That sector does not have that many units.',
        no_intel: 'Scan the sector before sending the T-1000.', game_over: 'The campaign is over.', no_game: 'There is no campaign in progress. Start a new one.', rate_limit: 'Too many orders in a row. Wait a minute.',
        unauthorized: 'Your session has expired. Sign in again.', default: 'The order did not reach the grid. Check your connection and repeat it.'
    },
    events: {
        start: () => 'Skynet Central online. Connor is hiding in one of the sectors.',
        turn: (e) => `Turn begins. +${e.energy} energy.`,
        scan: (e, n) => `${n[e.to]}: human force ${e.force}. No trace of Connor.`,
        scan_connor: (e, n) => `Connor located in ${n[e.to]}. Human force ${e.force}.`,
        build: (e, n) => `${n[e.to]} builds ${e.count} ${e.unit === 'hk' ? 'HK-Aerial' : 'T-800'}.`,
        move: (e, n) => `${units(e, 'HK')} from ${n[e.from]} to ${n[e.to]}.`,
        attack_won: (e, n) => `${n[e.to]} taken from ${n[e.from]}.`,
        attack_lost: (e, n) => `Assault on ${n[e.to]} repelled. ${units(e, 'HK')} destroyed.`,
        connor_fled: (e, n) => `Connor escaped from ${n[e.to]}.`,
        raid_held: (e, n) => `${n[e.to]} holds against an attack from ${n[e.from]}.`,
        raid_lost: (e, n) => `The resistance takes ${n[e.to]} from ${n[e.from]}.`,
        t1000_kill: (e, n) => `The T-1000 finds Connor in ${n[e.to]}.`,
        t1000_miss: (e, n) => `The T-1000 loses Connor in ${n[e.to]}.`,
        t1000_sabotage: (e, n) => `The T-1000 sabotages ${n[e.to]}.`,
        temporal_failed: () => '1984 does not change. The resistance sends its own protector and grows stronger.',
        end_connor: () => 'John Connor has been terminated.', end_extermination: () => 'All sectors are under control.',
        end_paradox: () => 'The timeline has changed.', end_core: () => 'Skynet Central has fallen.', end_grid: () => 'The defense grid is down.'
    }
};

export const TEXT = { es, en };
