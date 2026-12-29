export const TEXT = {
    es: {
        title: 'Visión T-800', secret: 'Prototipo clasificado',
        intro: 'Tu cámara, vista por un Terminator. Reconoce objetos, caras y gestos, y decide si eres amigo o enemigo. Cuidado con lo que haces con las manos.',
        privacy: 'La imagen se analiza en tu dispositivo: no se envía a ningún sitio. Solo se graba si pulsas «Grabar», y el vídeo se queda contigo.',
        mic: { on: 'Micrófono activado', off: 'Micrófono apagado', note: 'Al grabar un vídeo se usará también tu micrófono, para que se te oiga. Viene activado: si no lo quieres, apágalo aquí o durante la visión.', noteOff: 'Tus vídeos se grabarán sin tu voz, solo con los sonidos del Terminator.', failed: 'No se ha podido usar el micrófono: el vídeo se graba sin tu voz. Revisa el permiso en la barra de direcciones y vuelve a activarlo.' },
        start: 'Activar visión', back: 'Volver al panel', guide: 'Gestos', close: 'Cerrar', flip: 'Cambiar cámara', on: 'Sonido activo', off: 'Sin sonido', full: 'Pantalla completa', exit: 'Salir', retry: 'Reintentar',
        steps: { camera: 'Pidiendo permiso para la cámara…', objects: 'Cargando reconocimiento de objetos…', faces: 'Cargando análisis de caras…', hands: 'Cargando lectura de gestos…', body: 'Cargando análisis del cuerpo…' },
        errors: {
            denied: 'La cámara está bloqueada. Permítela en el icono de la barra de direcciones y vuelve a intentarlo.',
            missing: 'No encuentro ninguna cámara. Conecta una y vuelve a intentarlo.',
            busy: 'Otra aplicación está usando la cámara. Ciérrala y vuelve a intentarlo.',
            engine: 'No se ha podido cargar la visión. Comprueba la conexión y vuelve a intentarlo.',
            lost: 'Se ha perdido la señal de la cámara. Vuelve a activarla.'
        },
        clip: { record: 'Grabar', halt: 'Parar', title: 'Tu vídeo', preview: 'Vídeo grabado con la visión del Terminator', kept: 'Está solo en tu dispositivo y se borra al cerrar esta ventana. Descárgalo si quieres conservarlo.', webm: 'Tu navegador graba en WebM. Algunas redes no lo admiten: con Chrome, Edge o Safari sale en MP4.', send: 'Compartir vídeo', save: 'Descargar vídeo', again: 'Grabar otra vez', close: 'Cerrar', failed: 'No se ha podido grabar el vídeo. Vuelve a intentarlo.', message: 'Así me ve un Terminator. ¿Y a ti?' },
        peace: 'La calman', hostile: 'La enfadan', peaceNote: 'Mantén el gesto un momento delante de la cámara.', hostileNote: 'Si repites un insulto, se enfada más.', screen: 'Visión del Terminator en directo',
        hud: {
            mode: 'Modo búsqueda', locked: 'Objetivo fijado', scan: 'Analizando', none: 'Sin objetivos', human: 'Humano', objects: 'Objetos', distance: 'Distancia', threat: 'Amenaza', insults: 'Insultos', match: 'Coincidencia', checksum: 'Suma de control', obstacle: 'Obstáculo en ruta', face: 'Expresión', neutral: 'Neutra', gesture: 'Gesto', reply: 'Respuesta posible', criteria: 'Criterios', targets: 'Objetivos', sectors: 'Sectores', zones: { head: 'Cabeza', torso: 'Torso', arms: 'Mangas', pelvis: 'Pelvis', legs: 'Piernas' },
            faces: { smile: 'Amistosa', wink: 'Guiño', shout: 'Agresiva', gasp: 'Sorpresa', glare: 'Desafiante', asleep: 'Ojos cerrados', kiss: 'Beso' },
            level: { calm: 'Pacífico', watch: 'Bajo vigilancia', hostile: 'Hostil', terminate: 'Exterminar' },
            replies: ['Sí / No', '¿Y qué?', 'Vete, por favor', 'Vuelve más tarde', 'Que te den, capullo', 'Sayonara, baby']
        }
    },
    en: {
        title: 'T-800 vision', secret: 'Classified prototype',
        intro: 'Your camera, seen by a Terminator. It recognises objects, faces and gestures, and decides whether you are friend or foe. Watch what you do with your hands.',
        privacy: 'The image is analysed on your device: it is not sent anywhere. It is only recorded if you press “Record”, and the video stays with you.',
        mic: { on: 'Microphone on', off: 'Microphone off', note: 'Recording a video also uses your microphone, so people can hear you. It is on by default: if you do not want it, turn it off here or during the vision.', noteOff: 'Your videos will be recorded without your voice, with the Terminator sounds only.', failed: 'The microphone could not be used: the video is recorded without your voice. Check the permission in the address bar and turn it on again.' },
        start: 'Activate vision', back: 'Back to dashboard', guide: 'Gestures', close: 'Close', flip: 'Switch camera', on: 'Sound on', off: 'Sound off', full: 'Full screen', exit: 'Exit', retry: 'Try again',
        steps: { camera: 'Asking for camera access…', objects: 'Loading object recognition…', faces: 'Loading face analysis…', hands: 'Loading gesture reading…', body: 'Loading body analysis…' },
        errors: {
            denied: 'The camera is blocked. Allow it from the address bar icon and try again.',
            missing: 'I cannot find a camera. Connect one and try again.',
            busy: 'Another application is using the camera. Close it and try again.',
            engine: 'The vision could not be loaded. Check your connection and try again.',
            lost: 'The camera signal was lost. Activate it again.'
        },
        clip: { record: 'Record', halt: 'Stop', title: 'Your video', preview: 'Video recorded with Terminator vision', kept: 'It is only on your device and is deleted when you close this window. Download it if you want to keep it.', webm: 'Your browser records in WebM. Some networks do not accept it: Chrome, Edge and Safari produce MP4.', send: 'Share video', save: 'Download video', again: 'Record again', close: 'Close', failed: 'The video could not be recorded. Try again.', message: 'This is how a Terminator sees me. What about you?' },
        peace: 'These calm it', hostile: 'These anger it', peaceNote: 'Hold the gesture in front of the camera for a moment.', hostileNote: 'Repeating an insult makes it angrier.', screen: 'Live Terminator vision',
        hud: {
            mode: 'Search mode', locked: 'Target locked', scan: 'Analysing', none: 'No targets', human: 'Human', objects: 'Objects', distance: 'Range', threat: 'Threat', insults: 'Insults', match: 'Match', checksum: 'Checksum', obstacle: 'Obstacle in path', face: 'Expression', neutral: 'Neutral', gesture: 'Gesture', reply: 'Possible response', criteria: 'Criteria', targets: 'Targets', sectors: 'Sectors', zones: { head: 'Head', torso: 'Torso', arms: 'Sleeves', pelvis: 'Pelvis', legs: 'Legs' },
            faces: { smile: 'Friendly', wink: 'Wink', shout: 'Aggressive', gasp: 'Surprise', glare: 'Defiant', asleep: 'Eyes closed', kiss: 'Kiss' },
            level: { calm: 'Peaceful', watch: 'Under watch', hostile: 'Hostile', terminate: 'Terminate' },
            replies: ['Yes / No', 'Or what?', 'Go away', 'Please come back later', 'Screw you, jerk', 'Hasta la vista, baby']
        }
    }
};
