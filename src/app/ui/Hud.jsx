'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { signOut, useSession } from 'next-auth/react';
import { useAudio } from '../context/AudioContext';
import { useLanguage } from '../context/LanguageContext';
import { TIMELINES, setTimeline, useTimeline } from '../context/useTimeline';
import { Btn, Select } from './Kit';
import Logo from './Logo';
import s from './hud.module.css';

const TEXT = {
    es: {
        nav: { '/dashboard': 'Control', '/vision': 'Visión T-800', '/war': 'Guerra Futura', '/assembly': 'Montaje', '/hack': 'Intrusión', '/rescue': 'Kyle Reese' },
        menu: 'Secciones', more: 'Menú', operator: 'Operador', rank: 'Rango', alert: 'Alerta', clock: 'Hora del sistema',
        on: 'Sonido activo', off: 'Sin sonido', exit: 'Salir', timeline: 'Línea temporal', language: 'Idioma'
    },
    en: {
        nav: { '/dashboard': 'Control', '/vision': 'T-800 vision', '/war': 'Future War', '/assembly': 'Assembly', '/hack': 'Intrusion', '/rescue': 'Kyle Reese' },
        menu: 'Sections', more: 'Menu', operator: 'Operator', rank: 'Rank', alert: 'Alert', clock: 'System time',
        on: 'Sound on', off: 'Sound off', exit: 'Log out', timeline: 'Timeline', language: 'Language'
    }
};

// Actividad neuronal: tren de pulsos que recorre la cabecera
function Wave() {
    const ref = useRef(null);
    useEffect(() => {
        const canvas = ref.current;
        const g = canvas.getContext('2d');
        const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const css = getComputedStyle(document.documentElement);
        let raf = 0;
        const draw = (now) => {
            const w = canvas.clientWidth, h = canvas.clientHeight, k = Math.min(devicePixelRatio, 2);
            if (canvas.width !== Math.round(w * k)) {
                canvas.width = Math.round(w * k);
                canvas.height = Math.round(h * k);
            }
            g.setTransform(k, 0, 0, k, 0, 0);
            g.clearRect(0, 0, w, h);
            const t = now / 1000;
            [['--ice-deep', 0.6, 1.7], ['--ice', 1, 0], ['--skynet-red', 0.35, 3.1]].forEach(([color, size, phase]) => {
                g.strokeStyle = css.getPropertyValue(color);
                g.lineWidth = 1.25;
                g.beginPath();
                for (let x = 0; x <= w; x += 2) {
                    const p = (x / 150 - t * 0.55 + phase) % 1;
                    const beat = Math.exp(-(((p < 0 ? p + 1 : p) - 0.5) ** 2) * 160);
                    const y = h / 2 + (Math.sin(x * 0.31 - t * 9) * beat * 0.42 + Math.sin(x * 0.043 + t * 1.3 + phase) * 0.09) * h * size;
                    if (x) g.lineTo(x, y);
                    else g.moveTo(x, y);
                }
                g.stroke();
            });
            if (!still) raf = requestAnimationFrame(draw);
        };
        raf = requestAnimationFrame(draw);
        return () => cancelAnimationFrame(raf);
    }, []);
    return <canvas ref={ref} />;
}

function Clock({ language }) {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const id = setInterval(() => setNow(new Date()), 1000);
        return () => clearInterval(id);
    }, []);
    return <time dateTime={now.toISOString()}>{now.toLocaleTimeString(language)}</time>;
}

// `playing`: en móvil la cabecera se queda en una línea para dejar sitio al juego
export default function Hud({ alert = 3, playing = false, children }) {
    const [open, setOpen] = useState(false);
    const { data: session } = useSession();
    const { language, setLanguage } = useLanguage();
    const { isPlaying, toggleAudio } = useAudio();
    const timeline = useTimeline();
    const path = usePathname();
    const router = useRouter();
    const x = TEXT[language] ?? TEXT.es;
    const leave = async () => {
        await signOut({ redirect: false });
        router.push('/login');
    };

    return (
        <header className={s.hud} data-playing={playing || undefined} data-open={open || undefined}>
            <div className={s.top}>
                <Link href="/dashboard" className={s.brand}>
                    <Logo className={s.logo} />
                    <span className={`${s.maker} text-xl font-bold text-red-400 font-heading tracking-wider`} translate="no">CYBERDYNE SYSTEMS</span>
                    <span className={`${s.word} text-3xl font-bold text-red-500 font-heading tracking-wider`} translate="no">SKYNET</span>
                </Link>
                <Btn size="small" className={s.more} aria-expanded={open} onClick={() => setOpen(!open)}>
                    {x.more}
                </Btn>
                <div className={s.wave} aria-hidden="true">
                    <Wave />
                </div>
                <dl className={s.stats}>
                    <div>
                        <dt>{x.alert}</dt>
                        <dd className={s.defcon} role="img" aria-label={`${alert}/5`}>
                            {[1, 2, 3, 4, 5].map((n) => (
                                <i key={n} data-on={n <= alert || undefined} />
                            ))}
                        </dd>
                    </div>
                    <div>
                        <dt>{x.clock}</dt>
                        <dd>
                            <Clock language={language} />
                        </dd>
                    </div>
                    <div>
                        <dt>{x.operator}</dt>
                        <dd translate="no">{session?.user?.name}</dd>
                    </div>
                </dl>
            </div>
            <div className={s.bar}>
                <nav className={s.nav} aria-label={x.menu}>
                    {Object.entries(x.nav).map(([href, name]) => {
                        // La visión limita sus conexiones: necesita cargarse como página nueva
                        const Anchor = href === '/vision' ? 'a' : Link;
                        return (
                            <Anchor key={href} href={href} aria-current={path === href ? 'page' : undefined}>
                                {name}
                            </Anchor>
                        );
                    })}
                </nav>
                <div className={s.tools}>
                    {children}
                    <Btn size="small" aria-pressed={isPlaying} onClick={toggleAudio}>
                        {isPlaying ? x.on : x.off}
                    </Btn>
                    <Select aria-label={x.timeline} value={timeline} onChange={(e) => setTimeline(e.target.value)}>
                        {TIMELINES.map(({ id, name }) => (
                            <option key={id} value={id}>
                                {name}
                            </option>
                        ))}
                    </Select>
                    <Select aria-label={x.language} value={language} onChange={(e) => setLanguage(e.target.value)}>
                        <option value="es">ES</option>
                        <option value="en">EN</option>
                    </Select>
                    <Btn size="small" onClick={leave}>
                        {x.exit}
                    </Btn>
                </div>
            </div>
        </header>
    );
}
