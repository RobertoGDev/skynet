'use client';

import { useEffect, useRef, useState } from 'react';
import { SITE } from '../../lib/share.js';
import share from '../share/share.module.css';
import { Btn } from '../ui/Kit';
import s from './vision.module.css';

// Vista previa del vídeo recién grabado. Solo existe en memoria hasta que se descarga o se comparte
export default function Clip({ x, clip, onAgain, onClose }) {
    const dialog = useRef(null);
    const video = useRef(null), link = useRef(null);
    const [file] = useState(() => new File([clip.blob], `skynet-vision.${clip.type === 'video/mp4' ? 'mp4' : 'webm'}`, { type: clip.type }));
    const native = navigator.canShare?.({ files: [file] });

    useEffect(() => {
        if (!dialog.current.open) dialog.current.showModal();
        const made = URL.createObjectURL(file);
        video.current.src = made;
        link.current.href = made;
        return () => URL.revokeObjectURL(made);
    }, [file]);

    // Cancelar el menú del sistema también rechaza la promesa: no es un fallo
    const send = () => navigator.share({ files: [file], text: `${x.message} ${SITE}` }).catch(() => {});

    return (
        <dialog ref={dialog} className={share.sheet} aria-label={x.title} onClose={onClose}>
            <div className={`${share.card} ${s.clip}`}>
                <video ref={video} width={clip.width} height={clip.height} controls autoPlay playsInline aria-label={x.preview} />
            </div>
            <div className={share.side}>
                <h2>{x.title}</h2>
                <p>{x.kept}</p>
                {clip.type === 'video/mp4' ? null : <p>{x.webm}</p>}
                {native ? (
                    <Btn tone="primary" size="big" wide onClick={send}>
                        {x.send}
                    </Btn>
                ) : null}
                <a ref={link} href="#" className={share.save} data-main={!native || undefined} download={file.name}>
                    {x.save}
                </a>
                <div className={s.row}>
                    {onAgain ? (
                        <Btn size="small" onClick={onAgain}>
                            {x.again}
                        </Btn>
                    ) : null}
                    <Btn size="small" onClick={() => dialog.current.close()}>
                        {x.close}
                    </Btn>
                </div>
            </div>
        </dialog>
    );
}
