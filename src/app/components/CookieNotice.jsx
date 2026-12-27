'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { startAnalytics, setConsent, useConsent } from '../context/useConsent';
import { useLanguage } from '../context/LanguageContext';
import { Btn } from '../ui/Kit';
import s from './cookies.module.css';

const TEXT = {
    es: { title: 'Aviso de cookies', text: 'Skynet quiere contar sus visitas con cookies de Google Analytics. Solo se usan si aceptas.', more: 'Qué se mide', no: 'Rechazar', yes: 'Aceptar' },
    en: { title: 'Cookie notice', text: 'Skynet wants to count its visits with Google Analytics cookies. They are used only if you accept.', more: 'What is measured', no: 'Reject', yes: 'Accept' }
};

export default function CookieNotice() {
    const consent = useConsent();
    const { language } = useLanguage();
    const x = TEXT[language] ?? TEXT.es;

    useEffect(() => {
        if (consent === 'yes') startAnalytics();
    }, [consent]);

    if (consent !== null) return null;
    return (
        <section className={s.notice} aria-label={x.title} data-cookie-notice="">
            <p>
                {x.text} <Link href="/cookies">{x.more}</Link>
            </p>
            <div className={s.choices}>
                <Btn size="small" onClick={() => setConsent('no')}>
                    {x.no}
                </Btn>
                <Btn size="small" onClick={() => setConsent('yes')}>
                    {x.yes}
                </Btn>
            </div>
        </section>
    );
}
