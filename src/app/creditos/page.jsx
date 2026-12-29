'use client';

import { useSession } from 'next-auth/react';
import { useLanguage } from '../context/LanguageContext';
import { Btn, Panel } from '../ui/Kit';
import s from './creditos.module.css';

const BY3 = ['CC BY 3.0', 'https://creativecommons.org/licenses/by/3.0/'];
const BY4 = ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'];
const OFL = ['SIL OFL 1.1', 'https://openfontlicense.org'];
const APACHE = ['Apache 2.0', 'https://www.apache.org/licenses/LICENSE-2.0'];
const ODBL = ['ODbL', 'https://www.openstreetmap.org/copyright'];

// [apartado, obra, enlace, autoría, licencia, cambios]; los textos van en [es, en]
const CREDITS = [
    [['Voz de Skynet', 'Skynet’s voice'], 'The Sharvard Corpus', 'https://datashare.ed.ac.uk/handle/10283/574', 'V. Aubanel, M. L. García Lecumberri, M. Cooke', BY3, ['Voz sintetizada con Piper a partir de sus grabaciones, con el tono y la resonancia modificados.', 'Voice synthesised with Piper from their recordings, with altered pitch and resonance.']],
    [['Voz del Terminator', 'Terminator’s voice'], 'Soundza', 'https://soundza.com', 'Soundza', [['Uso libre', 'Free to use'], 'https://soundza.com/license'], ['Voz original generada con IA, que no imita a ninguna persona, con el tono y el ritmo ajustados.', 'Original AI-generated voice that imitates no real person, with adjusted pitch and pace.']],
    [['Poblaciones', 'Towns'], 'GeoNames', 'https://www.geonames.org', 'GeoNames', BY4, ['Selección de lugares cercanos a la ubicación elegida.', 'Selection of places near the chosen location.']],
    [['Mapa táctico', 'Tactical map'], 'OpenStreetMap', 'https://www.openstreetmap.org', ['Colaboradores de OpenStreetMap', 'OpenStreetMap contributors'], ODBL, ['Colores modificados.', 'Altered colours.']],
    [['Globo de Guerra Futura', 'Future War globe'], 'Natural Earth', 'https://www.naturalearthdata.com', 'Natural Earth', [['Dominio público', 'Public domain']]],
    [['Visión T-800', 'T-800 vision'], 'MediaPipe', 'https://ai.google.dev/edge/mediapipe', 'Google', APACHE, ['Reconocimiento de caras, manos, cuerpo y objetos, en el dispositivo.', 'Face, hand, body and object recognition, on the device.']],
    [['Modelo del T-800', 'T-800 model'], 'T-800 Endoskeleton in Parts', 'https://www.cgtrader.com', 'eldrdpre (CGTrader)', null, ['Materiales metálicos y montaje adaptados.', 'Metal materials and assembly adapted.']],
    [['Modelo del T-600', 'T-600 model'], 'T-600 Terminator Salvation V2', 'https://www.cgtrader.com/designers/skynet-2029', 'skynet-2029 (CGTrader)', null, ['Cortado en piezas, aligerado y con materiales metálicos.', 'Cut into parts, simplified and given metal materials.']],
    [['Modelo de la T-X', 'T-X model'], 'T-X Terminatrix Endoskeleton', 'https://www.printables.com/model/1974346', 'Model Magic (Printables)', [['Dominio público', 'Public domain']], ['Cortado en piezas, aligerado y con materiales metálicos.', 'Cut into parts, simplified and given metal materials.']],
    [['Tipografía de titulares', 'Heading typeface'], 'Terminator Real NFI', 'http://www.norfok.com', 'Thomas W. Otto, Norfok', [['Uso gratuito', 'Freeware']], ['Tildes, eñe y signos de apertura añadidos.', 'Accents, eñe and opening marks added.']],
    [['Tipografía de textos', 'Text typeface'], 'Saira', 'https://github.com/Omnibus-Type/Saira', 'Omnibus-Type', OFL],
    [['Batería de la intro', 'Intro drums'], 'Terminator Drums 003 - (170)', 'https://freesound.org/s/494954/', 'Xinematix (Freesound)', BY4, ['Recortado y ajustado para que se repita sin pausa.', 'Trimmed and adjusted to loop without a gap.']],
    [['Efectos de sonido', 'Sound effects'], 'Soundza', 'https://soundza.com', 'Soundza', [['Uso libre', 'Free to use'], 'https://soundza.com/license']]
];
const TEXT = {
    es: { title: 'Créditos', intro: 'Esta simulación usa el trabajo de estas personas y proyectos.', back: 'Volver', author: 'Autoría', licence: 'Licencia' },
    en: { title: 'Credits', intro: 'This simulation uses the work of these people and projects.', back: 'Back', author: 'By', licence: 'Licence' }
};

export default function CreditsPage() {
    const { status } = useSession();
    const { language } = useLanguage();
    const x = TEXT[language] ?? TEXT.es;
    const say = (value) => (Array.isArray(value) ? value[language === 'en' ? 1 : 0] : value);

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
                {CREDITS.map(([part, work, url, author, licence, changes]) => (
                    <Panel key={part[0]} title={say(part)}>
                        <a className={s.work} href={url} translate="no">
                            {work}
                        </a>
                        <dl className={s.facts}>
                            <dt>{x.author}</dt>
                            <dd>{say(author)}</dd>
                            {licence ? (
                                <>
                                    <dt>{x.licence}</dt>
                                    <dd>{licence[1] ? <a href={licence[1]}>{say(licence[0])}</a> : say(licence[0])}</dd>
                                </>
                            ) : null}
                        </dl>
                        {changes ? <p className={s.changes}>{say(changes)}</p> : null}
                    </Panel>
                ))}
            </div>
        </main>
    );
}
