'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import s from './kit.module.css';

const cx = (...names) => names.filter(Boolean).join(' ');

// Botón de acero. Con `href` es un enlace; con `reload`, uno que carga la página entera.
export function Btn({ href, tone, size, wide, cost, bare, reload, className, children, ...rest }) {
    const props = { className: cx(s.btn, tone === 'primary' && s.primary, size && s[size], wide && s.wide, className), ...rest };
    const inside = (
        <>
            <span className={s.eye} aria-hidden="true" />
            <span className={s.name}>{children}</span>
            {cost ? <span className={s.cost}>{cost}</span> : null}
            {bare || size === 'small' ? null : (
                <span className={s.locks} aria-hidden="true">
                    <i />
                    <i />
                    <i />
                </span>
            )}
        </>
    );
    const Anchor = reload ? 'a' : Link;
    return href ? (
        <Anchor href={href} {...props}>
            {inside}
        </Anchor>
    ) : (
        <button type="button" {...props}>
            {inside}
        </button>
    );
}

export function Select({ children, ...rest }) {
    return (
        <span className={s.select}>
            <select {...rest}>{children}</select>
        </span>
    );
}

export function Panel({ title, critical, flush, className, bodyClassName, children, ...rest }) {
    return (
        <section {...rest} className={cx(s.panel, critical && s.critical, className)} aria-label={title}>
            <div className={s.tabs}>
                <h2 className={s.tab}>{title}</h2>
                <span className={s.ghost} aria-hidden="true" />
                <span className={s.ghost} aria-hidden="true" />
            </div>
            <div className={cx(s.body, flush && s.flush, bodyClassName)}>{children}</div>
        </section>
    );
}

export function Meter({ label, value, text = `${Math.round(value)}%`, hot }) {
    return (
        <dl className={s.meter}>
            <dt>{label}</dt>
            <dd style={hot ? { color: 'var(--skynet-red)' } : undefined}>{text}</dd>
            <div className={s.cells} aria-hidden="true">
                <i style={{ '--v': value, '--tone': hot ? 'var(--skynet-red)' : 'var(--ice)' }} />
            </div>
        </dl>
    );
}

export const Kicker = ({ children }) => <p className={s.kicker}>{children}</p>;
export const Alert = ({ children }) => (
    <p className={s.alert} role="alert">
        {children}
    </p>
);

// Pantalla final de los juegos
export function Ending({ won, title, children, actions }) {
    const dialog = useRef(null);
    useEffect(() => {
        dialog.current.showModal();
    }, []);
    return (
        <dialog ref={dialog} className={s.ending} data-won={won || undefined} aria-label={title} onCancel={(e) => e.preventDefault()}>
            <h2>{title}</h2>
            {children}
            <div className={s.row}>{actions}</div>
        </dialog>
    );
}
