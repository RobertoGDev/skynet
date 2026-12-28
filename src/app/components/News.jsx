'use client';

import { useEffect, useRef, useState } from 'react';
import { tone } from '../audio/engine';
import { useLanguage } from '../context/LanguageContext';
import { cardOf } from '../../lib/share.js';
import { drawCard, SIZE } from '../share/card';
import { Btn } from '../ui/Kit';
import s from './news.module.css';

// Al anunciar otra cosa basta con cambiar este valor: todos volverán a ver el aviso una vez
const CURRENT = 'share-results';
const KEY = 'skynet-news';
const TEXT = {
    es: {
        title: 'Presume de tu partida', text: 'Al terminar cualquiera de los cuatro juegos, pulsa «Compartir resultado». Skynet prepara una imagen con la cara del Terminator y tu tiempo o tu puntuación.',
        hint: 'Compártela en tus redes y reta a quien quieras a superarte.', privacy: 'La imagen se crea en tu dispositivo y no lleva tu nombre.',
        go: 'Montar un T-\u2060800', later: 'Ahora no'
    },
    en: {
        title: 'Show off your game', text: 'When you finish any of the four games, press “Share result”. Skynet makes an image with the Terminator’s face and your time or score.',
        hint: 'Share it on your networks and dare anyone to beat you.', privacy: 'The image is created on your device and does not carry your name.',
        go: 'Build a T-\u2060800', later: 'Not now'
    }
};
const SAMPLE = { id: 't800', name: 'T-800', seconds: 222, integrity: 100, grade: 'S' };

// La misma imagen que se comparte, con una partida de ejemplo
function Sample({ language }) {
    const [url, setUrl] = useState(null);
    useEffect(() => {
        let alive = true, made = null;
        drawCard(cardOf('assembly', SAMPLE, language))
            .then((blob) => {
                if (!alive) return;
                made = URL.createObjectURL(blob);
                setUrl(made);
            })
            .catch(console.error);
        return () => {
            alive = false;
            if (made) URL.revokeObjectURL(made);
        };
    }, [language]);
    return (
        <div className={s.view} aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {url ? <img src={url} width={SIZE[0]} height={SIZE[1]} alt="" /> : null}
        </div>
    );
}

function wasSeen() {
    try {
        return localStorage.getItem(KEY) === CURRENT;
    } catch {
        return false;
    }
}

// Novedad de la web: sale una vez por navegador al llegar al panel
export default function News() {
    const { language } = useLanguage();
    const [open, setOpen] = useState(() => !wasSeen());
    const dialog = useRef(null);
    const x = TEXT[language] ?? TEXT.es;

    useEffect(() => {
        if (!open) return;
        dialog.current.showModal();
        dialog.current.scrollTop = 0; // al enfocar el botón, en móvil se saltaría la imagen
        tone(300, { to: 1500, time: 0.16, volume: 0.1, type: 'triangle' });
    }, [open]);

    if (!open) return null;
    const done = () => {
        try {
            localStorage.setItem(KEY, CURRENT);
        } catch {
            // Sin almacenamiento, volverá a salir en la próxima visita
        }
    };
    return (
        <dialog ref={dialog} className={s.news} aria-labelledby="news-title" aria-describedby="news-text" onClose={() => (done(), setOpen(false))}>
            <Sample language={language} />
            <div className={s.body}>
                <h2 id="news-title">{x.title}</h2>
                <p id="news-text">{x.text}</p>
                <p>{x.hint}</p>
                <p className={s.privacy}>{x.privacy}</p>
                <div className={s.choices}>
                    <Btn tone="primary" size="big" href="/assembly" onClick={done}>
                        {x.go}
                    </Btn>
                    <Btn size="big" onClick={() => dialog.current.close()}>
                        {x.later}
                    </Btn>
                </div>
            </div>
        </dialog>
    );
}
