import { HOME } from '../../lib/hack/engine.js';
import s from './hack.module.css';

const SPOT = { local: [70, 300], satelite: [250, 70], central: [255, 220], fabrica: [250, 380], silo: [440, 220] };
const LINKS = [['local', 'satelite'], ['local', 'central'], ['local', 'fabrica'], ['satelite', 'silo'], ['central', 'silo'], ['fabrica', 'silo']];
const ICON = {
    local: <path d="M-16-12h32v20h-32zM-8 14H8M0 8v6" />,
    satelite: <path d="M-6-6 6 6M-20-8l8-8 8 8-8 8zM4 8l8-8 8 8-8 8zM-4 12a10 10 0 0 0 8 8" />,
    central: <path d="M-16 16c4-10 4-18 2-30h12c-2 12-2 20 2 30zM4 16v-18h12v18M-10-20c4-4 8 0 12-4" />,
    fabrica: <path d="M-18 16V-4l10 6v-6l10 6v-16h8v30zM-10 10h4M0 10h4" />,
    silo: <path d="M0-20c6 6 6 14 6 24h-12c0-10 0-18 6-24zM-6 4l-6 10h6M6 4l6 10H6M-16 18h32" />
};
const NAMES = {
    es: { local: 'Tú', satelite: 'satelite', central: 'central', fabrica: 'fabrica', silo: 'silo', map: 'Mapa de la red', recon: 'Reconocimiento', hk: 'HK aéreos', tanque: 'Tanques HK' },
    en: { local: 'You', satelite: 'satelite', central: 'central', fabrica: 'fabrica', silo: 'silo', map: 'Network map', recon: 'Recon', hk: 'Aerial HKs', tanque: 'HK tanks' }
};

// Dibujo de la red: se ilumina lo que ya conoces y late la máquina donde estás
export default function Net({ game, language }) {
    const n = NAMES[language] ?? NAMES.es;
    const known = (host) => host === HOME || game.scanned;
    const units = Object.keys(game.units).filter((u) => game.units[u]);
    return (
        <div className={s.net}>
            <svg viewBox="0 0 510 460" role="img" aria-label={n.map}>
                {LINKS.map(([a, b]) => {
                    const d = `M${SPOT[a]} L${SPOT[b]}`;
                    const live = game.host === b && known(b);
                    return (
                        <g key={a + b} opacity={known(b) ? 1 : 0.12}>
                            <path d={d} className={s.link} data-live={live || undefined} />
                            {known(b) ? (
                                <circle r="3" fill={live ? 'var(--skynet-red)' : 'var(--ice)'} className={s.packet} style={{ offsetPath: `path("${d}")`, animationDuration: live ? '1s' : '3.4s' }} />
                            ) : null}
                        </g>
                    );
                })}
                {Object.entries(SPOT).map(([host, [px, py]]) => (
                    <g key={host} transform={`translate(${px} ${py})`} className={s.host} data-here={game.host === host || undefined} data-known={known(host) || undefined} data-off={(host === 'central' && game.blackout) || undefined}>
                        <path d="M-34-22-22-34H34V22L22 34H-34z" />
                        <g>{ICON[host]}</g>
                        <text y="54">{known(host) ? n[host] : '?'}</text>
                    </g>
                ))}
            </svg>
            {units.length ? (
                <ul className={s.units}>
                    {units.map((u) => (
                        <li key={u}>{n[u]}</li>
                    ))}
                </ul>
            ) : null}
        </div>
    );
}
