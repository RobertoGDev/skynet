'use client';

import { useSession } from 'next-auth/react';
import { setConsent, useConsent } from '../context/useConsent';
import { useLanguage } from '../context/LanguageContext';
import { Btn, Panel } from '../ui/Kit';
import s from '../creditos/creditos.module.css';

const TEXT = {
    es: {
        title: 'Cookies', back: 'Volver', intro: 'Qué guarda esta web en tu navegador y para qué.',
        choice: 'Tu elección', now: { yes: 'Has aceptado las cookies de Google Analytics.', no: 'Has rechazado las cookies de Google Analytics. No se carga nada de Google Analytics.', none: 'Aún no has elegido. Mientras tanto no se carga nada de Google Analytics.' },
        change: 'Puedes cambiar de opinión cuando quieras. Si rechazas, se borran las cookies de Analytics.', yes: 'Aceptar', no: 'Rechazar',
        stats: 'Estadísticas, solo si aceptas',
        statsText: ['Google Analytics cuenta las visitas: páginas vistas, de dónde llegas, país y ciudad aproximados, tipo de dispositivo y navegador, y acciones como desplazarte o pulsar enlaces.', 'Sirve para saber cuánta gente entra. No se usa para publicidad, y a Google no se le envían tu usuario, tu contraseña ni lo que escribes en el chat.'],
        facts: [['Cookies', '_ga y _ga_TXR29FFVN0'], ['Duración', 'Hasta 2 años; al año te volvemos a preguntar'], ['Quién recibe los datos', 'Google, que puede tratarlos fuera de la Unión Europea']], policy: 'Cómo usa Google estos datos',
        needed: 'Necesarias', neededText: ['Mantienen tu sesión abierta y protegen el acceso. También se guardan en tu navegador el idioma, el sonido, los tutoriales y novedades vistos y tu elección sobre las cookies.', 'La sesión es imprescindible para entrar y las preferencias las eliges tú, por eso no piden permiso.'],
        camera: 'Cámara y micrófono', cameraText: ['La Visión T-800 usa la cámara solo si le das permiso. La imagen se analiza en tu dispositivo: no se envía a ningún sitio. Solo se graba si pulsas «Grabar»; el vídeo se queda en tu dispositivo y se borra si no lo descargas o lo compartes.', 'El micrófono se abre solo mientras grabas, para que se te oiga en el vídeo. Viene activado y puedes apagarlo antes de grabar o durante la grabación. Tu voz tampoco se envía a ningún sitio.', 'Reconoce gestos, expresiones y objetos, pero no identifica a nadie. La cámara se apaga al salir y puedes retirar el permiso en los ajustes del navegador.']
    },
    en: {
        title: 'Cookies', back: 'Back', intro: 'What this site stores in your browser, and why.',
        choice: 'Your choice', now: { yes: 'You have accepted Google Analytics cookies.', no: 'You have rejected Google Analytics cookies. Nothing from Google Analytics is loaded.', none: 'You have not chosen yet. Until you do, nothing from Google Analytics is loaded.' },
        change: 'You can change your mind at any time. If you reject, the Analytics cookies are deleted.', yes: 'Accept', no: 'Reject',
        stats: 'Statistics, only if you accept',
        statsText: ['Google Analytics counts visits: pages viewed, where you came from, approximate country and city, type of device and browser, and actions such as scrolling or following links.', 'It tells us how many people visit. It is not used for advertising, and your username, your password and what you type in the chat are not sent to Google.'],
        facts: [['Cookies', '_ga and _ga_TXR29FFVN0'], ['Duration', 'Up to 2 years; we ask you again after one'], ['Who receives the data', 'Google, which may process it outside the European Union']], policy: 'How Google uses this data',
        needed: 'Necessary', neededText: ['They keep you signed in and protect access. Your browser also stores the language, sound, tutorials and news seen, and your cookie choice.', 'The session is essential to sign in and you set the preferences yourself, so they need no permission.'],
        camera: 'Camera and microphone', cameraText: ['T-800 vision uses the camera only if you allow it. The image is analysed on your device: it is not sent anywhere. It is only recorded if you press “Record”; the video stays on your device and is deleted unless you download or share it.', 'The microphone is only open while you record, so people can hear you in the video. It is on by default and you can turn it off before or during recording. Your voice is not sent anywhere either.', 'It recognises gestures, expressions and objects, but identifies nobody. The camera turns off when you leave, and you can withdraw permission in your browser settings.']
    }
};

export default function CookiesPage() {
    const { status } = useSession();
    const { language } = useLanguage();
    const consent = useConsent();
    const x = TEXT[language] ?? TEXT.es;

    return (
        <main className={s.page}>
            <header className={s.head}>
                <h1>{x.title}</h1>
                <Btn size="small" href={status === 'authenticated' ? '/dashboard' : '/login'}>
                    {x.back}
                </Btn>
            </header>
            <p className={s.intro}>{x.intro}</p>
            <div className={s.list}>
                <Panel title={x.choice}>
                    <p role="status">{x.now[consent ?? 'none']}</p>
                    <p className={s.changes}>{x.change}</p>
                    <div className={s.choices}>
                        <Btn size="small" aria-pressed={consent === 'no'} onClick={() => setConsent('no')}>
                            {x.no}
                        </Btn>
                        <Btn size="small" aria-pressed={consent === 'yes'} onClick={() => setConsent('yes')}>
                            {x.yes}
                        </Btn>
                    </div>
                </Panel>
                <Panel title={x.stats}>
                    {x.statsText.map((text) => (
                        <p key={text} className={s.para}>
                            {text}
                        </p>
                    ))}
                    <dl className={s.facts}>
                        {x.facts.map(([name, value]) => (
                            <div key={name} className={s.fact}>
                                <dt>{name}</dt>
                                <dd translate={value.startsWith('_ga') ? 'no' : undefined}>{value}</dd>
                            </div>
                        ))}
                    </dl>
                    <p className={s.changes}>
                        <a href={`https://policies.google.com/technologies/partner-sites?hl=${language}`}>{x.policy}</a>
                    </p>
                </Panel>
                <Panel title={x.camera}>
                    {x.cameraText.map((text) => (
                        <p key={text} className={s.para}>
                            {text}
                        </p>
                    ))}
                </Panel>
                <Panel title={x.needed}>
                    {x.neededText.map((text) => (
                        <p key={text} className={s.para}>
                            {text}
                        </p>
                    ))}
                </Panel>
            </div>
        </main>
    );
}
