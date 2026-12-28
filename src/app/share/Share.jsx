'use client';

import { useEffect, useRef, useState } from 'react';
import { cardOf, linksOf, messageOf, SITE } from '../../lib/share.js';
import { useLanguage } from '../context/LanguageContext';
import { Alert, Btn } from '../ui/Kit';
import { drawCard, SIZE } from './card';
import s from './share.module.css';

const TEXT = {
    es: { open: 'Compartir resultado', title: 'Comparte tu partida', drawing: 'Preparando la imagen…', send: 'Compartir imagen', save: 'Descargar imagen', post: 'O publica solo el texto y el enlace. Para que salga la imagen, descárgala y adjúntala.', on: (n) => `Publicar en ${n}`, close: 'Cerrar', failed: 'No se ha podido crear la imagen. Aún puedes publicar el texto.' },
    en: { open: 'Share result', title: 'Share your game', drawing: 'Preparing the image…', send: 'Share image', save: 'Download image', post: 'Or post just the text and link. To include the image, download it and attach it.', on: (n) => `Post on ${n}`, close: 'Close', failed: 'The image could not be created. You can still post the text.' }
};

function Sheet({ game, result, onClose }) {
    const { language } = useLanguage();
    const x = TEXT[language] ?? TEXT.es;
    const dialog = useRef(null);
    const [image, setImage] = useState(null); // { file, url }
    const [failed, setFailed] = useState(false);
    const card = cardOf(game, result, language);
    const message = messageOf(card);
    const key = JSON.stringify(card);

    useEffect(() => {
        if (!dialog.current.open) dialog.current.showModal();
    }, []);
    useEffect(() => {
        let alive = true, url = null;
        drawCard(JSON.parse(key))
            .then((blob) => {
                if (!alive) return;
                url = URL.createObjectURL(blob);
                setImage({ url, file: new File([blob], `skynet-${game}.jpg`, { type: 'image/jpeg' }) });
            })
            .catch((error) => {
                console.error(error);
                if (alive) setFailed(true);
            });
        return () => {
            alive = false;
            if (url) URL.revokeObjectURL(url);
        };
    }, [key, game]);

    const native = image && navigator.canShare?.({ files: [image.file] });
    // Cancelar el menú del sistema también rechaza la promesa: no es un fallo
    const send = () => navigator.share({ files: [image.file], text: `${message} ${SITE}` }).catch(() => {});

    return (
        <dialog ref={dialog} className={s.sheet} aria-label={x.title}
            // React sube estos avisos a la pantalla final que hay debajo: ahí la cerrarían o anularían Escape
            onCancel={(e) => e.stopPropagation()}
            onClose={(e) => {
                e.stopPropagation();
                onClose();
            }}>
            <div className={s.card}>
                {image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={image.url} width={SIZE[0]} height={SIZE[1]} alt={`${message} ${card.detail}`} />
                ) : (
                    <p role="status">{failed ? '' : x.drawing}</p>
                )}
            </div>
            <div className={s.side}>
                <h2>{x.title}</h2>
                {failed ? <Alert>{x.failed}</Alert> : null}
                {native ? (
                    <Btn tone="primary" size="big" wide onClick={send}>
                        {x.send}
                    </Btn>
                ) : null}
                {image ? (
                    <a className={s.save} data-main={!native || undefined} href={image.url} download={image.file.name}>
                        {x.save}
                    </a>
                ) : null}
                <p>{x.post}</p>
                <ul>
                    {linksOf(message).map(([name, href]) => (
                        <li key={name}>
                            <a href={href} target="_blank" rel="noopener noreferrer" aria-label={x.on(name)}>
                                {name}
                            </a>
                        </li>
                    ))}
                </ul>
                <Btn size="small" onClick={() => dialog.current.close()}>
                    {x.close}
                </Btn>
            </div>
        </dialog>
    );
}

// Botón para la pantalla final. `result` son los datos que pide cardOf() para ese juego
export default function Share({ game, result }) {
    const { language } = useLanguage();
    const [open, setOpen] = useState(false);
    return (
        <>
            <Btn size="big" onClick={() => setOpen(true)}>
                {(TEXT[language] ?? TEXT.es).open}
            </Btn>
            {open ? <Sheet game={game} result={result} onClose={() => setOpen(false)} /> : null}
        </>
    );
}
