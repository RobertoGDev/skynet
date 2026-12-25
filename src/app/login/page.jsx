'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { signIn } from 'next-auth/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { play, say, unlock } from '../audio/engine';
import { useLanguage } from '../context/LanguageContext';
import { Alert, Btn, Meter, Panel } from '../ui/Kit';
import s from './login.module.css';

const T800 = dynamic(() => import('../three/T800'), { ssr: false });
const STEPS = [
    ['NEURAL_SEQUENCES', 0],
    ['DEFENSE_CORES', 25],
    ['USER_DATABASE', 45],
    ['SECURITY_PROTOCOLS', 65]
];

export default function LoginPage() {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [boot, setBoot] = useState(0);
    const woken = useRef(false);
    const router = useRouter();
    const { language, t } = useLanguage();

    useEffect(() => {
        const id = setInterval(() => setBoot((v) => Math.min(100, v + 4)), 50);
        return () => clearInterval(id);
    }, []);

    // Pulsar el primer campo da permiso de sonido: la máquina despierta
    const wake = () => {
        if (woken.current) return;
        woken.current = true;
        unlock();
        setTimeout(() => play('powerup', { volume: 0.6 }), 60);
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
            if (language === 'es') say('welcome');
            try {
                sessionStorage.removeItem('skynet-terminal-seen');
            } catch {
                // Sin almacenamiento la secuencia de arranque sale siempre
            }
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
                    </Panel>
                )}
                <p className={s.foot}>
                    {t('RESTRICTED_ACCESS')} <Link href="/creditos">{language === 'en' ? 'Credits' : 'Créditos'}</Link>
                </p>
            </div>
        </main>
    );
}
