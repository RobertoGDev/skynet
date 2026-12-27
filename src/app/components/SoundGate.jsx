'use client';

import { useEffect, useRef } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { Btn } from '../ui/Kit';
import Logo from '../ui/Logo';
import s from './soundgate.module.css';

const TEXT = {
    es: { title: 'La experiencia completa se vive con sonido', text: 'Voces, alarmas y música forman parte de Skynet. Podrás cambiarlo después desde el panel.', yes: 'Activar sonido', no: 'Entrar sin sonido' },
    en: { title: 'The full experience is lived with sound', text: 'Voices, alarms and music are part of Skynet. You can change this later from the dashboard.', yes: 'Turn sound on', no: 'Enter without sound' }
};

// Pregunta previa a la web: la pulsación es también el permiso que pide el navegador para sonar
export default function SoundGate({ onChoose }) {
    const dialog = useRef(null);
    const { language } = useLanguage();
    const x = TEXT[language] ?? TEXT.es;

    useEffect(() => {
        dialog.current.showModal();
    }, []);

    return (
        <dialog ref={dialog} className={s.gate} aria-labelledby="sound-title" aria-describedby="sound-text" onCancel={(e) => (e.preventDefault(), onChoose(false))}>
            <Logo className={s.logo} />
            <h2 id="sound-title">{x.title}</h2>
            <p id="sound-text">{x.text}</p>
            <div className={s.choices}>
                <Btn tone="primary" size="big" onClick={() => onChoose(true)}>
                    {x.yes}
                </Btn>
                <Btn size="big" onClick={() => onChoose(false)}>
                    {x.no}
                </Btn>
            </div>
        </dialog>
    );
}
