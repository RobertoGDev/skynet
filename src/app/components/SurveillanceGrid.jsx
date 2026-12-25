'use client';

import { useFeed } from '../context/useFeed';
import { useLanguage } from '../context/LanguageContext';
import s from './dash.module.css';

const FEEDS = ['video1', 'video2', null, 'video3', 'video4', 'video5'];

export default function SurveillanceGrid() {
    const { zone } = useFeed();
    const { t } = useLanguage();
    return (
        <div className={s.cameras}>
            {FEEDS.map((feed, i) => (
                <figure key={feed ?? 'none'} className={s.camera}>
                    <div className={s.video}>
                        {feed ? (
                            <>
                                <video src={`/videos/${feed}.mp4`} autoPlay loop muted playsInline preload="metadata" aria-hidden="true" />
                                <span className={s.cross} aria-hidden="true" />
                            </>
                        ) : (
                            <p className={s.noSignal}>{t('NO_SIGNAL')}</p>
                        )}
                    </div>
                    <figcaption>
                        <b>{zone.places[i]?.name ?? t('CONNECTING')}</b>
                        <span>{String(i + 1).padStart(2, '0')}</span>
                    </figcaption>
                </figure>
            ))}
        </div>
    );
}
