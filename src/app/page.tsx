'use client';

import { useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useLanguage } from './context/LanguageContext';
import Logo from './ui/Logo';
import s from './home.module.css';

const MIN = 2000; // lo que dura la barra
const MAX = 5000; // si la sesión no responde, al acceso

export default function Home() {
    const { status } = useSession();
    const router = useRouter();
    const { t } = useLanguage();

    useEffect(() => {
        const id = setTimeout(() => router.push(status === 'authenticated' ? '/dashboard' : '/login'), status === 'loading' ? MAX : MIN);
        return () => clearTimeout(id);
    }, [status, router]);

    return (
        <main className={s.page}>
            <Logo className={s.logo} />
            <p className={s.maker} translate="no">
                Cyberdyne Systems
            </p>
            <h1 className={s.title}>{t('SKYNET_DEFENSE_SYSTEM')}</h1>
            <div className={s.bar} aria-hidden="true">
                <i />
            </div>
            <p className={s.status} role="status">
                {t('INITIALIZING_SYSTEMS')}
            </p>
            <p className={s.next}>
                {t('REDIRECTING')}
                {status === 'loading' ? '…' : t(status === 'authenticated' ? 'TO_DASHBOARD' : 'TO_LOGIN')}
            </p>
        </main>
    );
}
