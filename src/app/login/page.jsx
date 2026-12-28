'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { getProviders, signIn } from 'next-auth/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { play, say, unlock } from '../audio/engine';
import { useLanguage } from '../context/LanguageContext';
import { Alert, Btn, Meter, Panel } from '../ui/Kit';
import Logo from '../ui/Logo';
import s from './login.module.css';

const T800 = dynamic(() => import('../three/T800'), { ssr: false });
const STEPS = [
    ['NEURAL_SEQUENCES', 0],
    ['DEFENSE_CORES', 25],
    ['USER_DATABASE', 45],
    ['SECURITY_PROTOCOLS', 65]
];

const TEXT = {
    es: { or: '¿Eres nuevo? Entra o regístrate con tu cuenta', google: 'Continuar con Google', privacy: 'Entras con un alias. No guardamos ni tu nombre ni tu correo.', verified: 'Identidad verificada', welcome: 'Bienvenido a la red.', opening: 'Abriendo la consola de arranque…' },
    en: { or: 'New here? Sign in or register with your account', google: 'Continue with Google', privacy: 'You get an alias. We store neither your name nor your email.', verified: 'Identity verified', welcome: 'Welcome to the network.', opening: 'Opening the startup console…' }
};

// Logotipo oficial, como pide Google para sus botones de acceso
const GoogleMark = () => (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24s.92 7.54 2.56 10.78l7.97-6.19z" />
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
);

// Cada entrada, con contraseña o con Google, vuelve a pasar por la consola de arranque
function replayBoot() {
    try {
        sessionStorage.removeItem('skynet-terminal-seen');
    } catch {
        // Sin almacenamiento la secuencia de arranque sale siempre
    }
}

export default function LoginPage() {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [google, setGoogle] = useState(false);
    const [verified, setVerified] = useState(false);
    const [boot, setBoot] = useState(0);
    const woken = useRef(false);
    const router = useRouter();
    const { language, t } = useLanguage();
    const x = TEXT[language] ?? TEXT.es;

    useEffect(() => {
        const id = setInterval(() => setBoot((v) => Math.min(100, v + 4)), 50);
        return () => clearInterval(id);
    }, []);

    // El acceso con Google aparece solo si el servidor lo tiene configurado
    useEffect(() => {
        let alive = true;
        getProviders().then((list) => {
            if (!alive) return;
            setGoogle(Boolean(list?.google));
            if (new URLSearchParams(location.search).has('error')) setError(t('ACCESS_DENIED'));
        });
        return () => {
            alive = false;
        };
    }, [t]);

    // Pulsar el primer campo da permiso de sonido: la máquina despierta
    const wake = () => {
        if (woken.current) return;
        woken.current = true;
        unlock();
        setTimeout(() => play('whoosh', { volume: 0.7 }), 60);
    };

    const submit = async (e) => {
        e.preventDefault();
        if (!username || !password) {
            setError(t('IDENTIFICATION_REQUIRED'));
            document.getElementById(username ? 'password' : 'username').focus();
            play('error');
            return;
        }
        setBusy(true);
        setError('');
        play('glitch', { volume: 0.5 });
        try {
            const result = await signIn('credentials', { redirect: false, username, password });
            if (!result || result.error) {
                setError(t(result ? 'ACCESS_DENIED' : 'SYSTEM_ERROR'));
                play('error');
                if (language === 'es') say('denied');
                setBusy(false);
                return;
            }
            play('door', { volume: 0.8 });
            setVerified(true);
            replayBoot();
            router.prefetch('/dashboard');
            // La consola habla nada más abrirse: antes tiene que acabar la bienvenida
            const wait = (ms) => new Promise((done) => setTimeout(done, ms));
            await Promise.all([wait(1800), language === 'es' && Promise.race([say('welcome'), wait(7000)])]);
            router.push('/dashboard');
        } catch (failure) {
            console.error(t('AUTH_ERROR'), failure);
            setError(t('SYSTEM_ERROR'));
            setBusy(false);
        }
    };

    return (
        <main className={s.page}>
            <div className={s.figure}>
                <T800 bust label="T-800" />
            </div>
            <div className={s.side}>
                <div>
                    <p className={s.maker} translate="no">
                        <Logo className={s.mark} />
                        Cyberdyne Systems
                    </p>
                    <h1 className={`${s.logo} text-4xl md:text-7xl mb-2 text-red-600`} translate="no">
                        SKYNET
                    </h1>
                    <p className="text-2xl text-red-400">{t('MODEL_SERIES')}</p>
                </div>
                {boot < 100 ? (
                    <Panel title={t('STARTING_SKYNET')}>
                        <div className={s.checks}>
                            {STEPS.map(([key, from]) => {
                                const value = Math.max(0, Math.min(100, (boot - from) * 2.9));
                                return <Meter key={key} label={t(key)} value={value} text={value >= 100 ? t('ONLINE') : `${Math.round(value)}%`} />;
                            })}
                        </div>
                    </Panel>
                ) : verified ? (
                    <Panel title={t('SECURE_ACCESS_TERMINAL')}>
                        <div ref={(node) => node?.focus()} className={s.verified} role="status" tabIndex={-1}>
                            <h2>{x.verified}</h2>
                            <p>{x.welcome}</p>
                            <p>{x.opening}</p>
                        </div>
                    </Panel>
                ) : (
                    <Panel title={t('SECURE_ACCESS_TERMINAL')}>
                        <form onSubmit={submit} onPointerDown={wake} onKeyDown={wake} className={s.form} noValidate>
                            {error ? <Alert>{error}</Alert> : null}
                            <div className={s.field}>
                                <label htmlFor="username">{t('TECH_COM_ID').replace(':', '')}</label>
                                <input id="username" name="username" type="text" value={username} onChange={(e) => (setUsername(e.target.value), play('key', { volume: 0.5 }))} autoComplete="username" spellCheck={false} autoCapitalize="none" />
                            </div>
                            <div className={s.field}>
                                <label htmlFor="password">{t('ACCESS_CODE').replace(':', '')}</label>
                                <input id="password" name="password" type="password" value={password} onChange={(e) => (setPassword(e.target.value), play('key', { volume: 0.5 }))} autoComplete="current-password" />
                            </div>
                            <Btn type="submit" tone="primary" size="big" wide disabled={busy}>
                                {t(busy ? 'VERIFYING_ACCESS' : 'LOGIN')}
                            </Btn>
                        </form>
                        {google ? (
                            <div className={s.google}>
                                <p>{x.or}</p>
                                <button type="button" onClick={() => (replayBoot(), signIn('google', { callbackUrl: '/dashboard' }))}>
                                    <GoogleMark />
                                    {x.google}
                                </button>
                                <p>{x.privacy}</p>
                            </div>
                        ) : null}
                    </Panel>
                )}
                <p className={s.foot}>
                    {t('RESTRICTED_ACCESS')}{' '}
                    <span className={s.links}>
                        <Link href="/creditos">{language === 'en' ? 'Credits' : 'Créditos'}</Link>
                        <Link href="/cookies">Cookies</Link>
                    </span>
                </p>
            </div>
        </main>
    );
}
