'use client';

import { useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useLanguage } from '../context/LanguageContext';
import { Btn } from '../ui/Kit';
import s from './dash.module.css';

const T800 = dynamic(() => import('../three/T800'), { ssr: false });
const TEXT = {
    es: {
        figure: 'Endoesqueleto T-800 completo en 3D', spec: 'Cyberdyne Systems modelo 101', open: 'Ampliar', close: 'Cerrar',
        views: [['all', 'Entero'], ['head', 'Cabeza'], ['chest', 'Torso'], ['legs', 'Piernas']],
        hint: 'Arrastra para girarlo, usa la rueda o dos dedos para acercarte y el botón derecho para desplazarlo.',
        facts: [['Altura', '1,82 m'], ['Chasis', 'Hiperaleación de coltán'], ['Energía', 'Célula nuclear, 120 años'], ['Procesador', 'Red neuronal que aprende']]
    },
    en: {
        figure: 'Full T-800 endoskeleton in 3D', spec: 'Cyberdyne Systems Model 101', open: 'Enlarge', close: 'Close',
        views: [['all', 'Full body'], ['head', 'Head'], ['chest', 'Torso'], ['legs', 'Legs']],
        hint: 'Drag to turn it, use the wheel or two fingers to zoom, and the right button to pan.',
        facts: [['Height', '1.82 m'], ['Chassis', 'Coltan hyperalloy'], ['Power', 'Nuclear cell, 120 years'], ['Processor', 'Learning neural net']]
    }
};

export default function CombatModel() {
    const { language } = useLanguage();
    const x = TEXT[language] ?? TEXT.es;
    const dialog = useRef(null);
    const model = useRef(null);
    const [open, setOpen] = useState(false);
    const [view, setView] = useState('all');
    const show = () => {
        setView('all');
        setOpen(true);
        dialog.current.showModal();
    };
    const look = (name) => {
        setView(name);
        model.current?.view(name);
    };
    return (
        <div className={s.figure}>
            {/* Con la ampliación abierta, la figura pequeña descansa */}
            {open ? null : <T800 label={x.figure} />}
            <div className={s.figureInfo}>
                <p>
                    <strong>T-800</strong>
                    <span>{x.spec}</span>
                </p>
                <Btn size="small" onClick={show}>
                    {x.open}
                </Btn>
            </div>
            <dialog ref={dialog} className={s.viewer} aria-label={x.figure} onClose={() => setOpen(false)}>
                {open ? (
                    <>
                        <T800 ref={model} explore label={x.figure} />
                        <div className={s.viewerInfo}>
                            <h2>T-800</h2>
                            <dl className={s.facts}>
                                {x.facts.map(([name, value]) => (
                                    <div key={name}>
                                        <dt>{name}</dt>
                                        <dd>{value}</dd>
                                    </div>
                                ))}
                            </dl>
                        </div>
                        <div className={s.viewerBar}>
                            {x.views.map(([id, name]) => (
                                <Btn key={id} size="small" aria-pressed={view === id} onClick={() => look(id)}>
                                    {name}
                                </Btn>
                            ))}
                            <p>{x.hint}</p>
                        </div>
                        <div className={s.viewerClose}>
                            <Btn size="small" onClick={() => dialog.current.close()}>
                                {x.close}
                            </Btn>
                        </div>
                    </>
                ) : null}
            </dialog>
        </div>
    );
}
