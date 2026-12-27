'use client';

import { useSyncExternalStore } from 'react';
import { GA_ID, KEY, cookieDomains, decode, encode, gaCookies, measurable } from '../../lib/consent.js';

const listeners = new Set();
let memory;
let loaded = false;

function read() {
    if (memory !== undefined) return memory;
    try {
        memory = decode(localStorage.getItem(KEY));
    } catch {
        memory = null; // almacenamiento bloqueado: se pregunta en cada visita
    }
    return memory;
}

// Carga Google Analytics: solo se llama con el permiso dado
export function startAnalytics() {
    if (loaded || !measurable(location.hostname)) return;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() {
        window.dataLayer.push(arguments);
    };
    // Solo estadísticas: nada de publicidad ni de datos personales
    window.gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    // Con `set` y antes de `js`: esta propiedad se configura sola e ignora lo que se pase en `config`
    window.gtag('set', { allow_google_signals: false, allow_ad_personalization_signals: false, cookie_domain: location.hostname });
    window.gtag('js', new Date());
    window.gtag('config', GA_ID);
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
    document.head.append(script);
}

function forget() {
    window[`ga-disable-${GA_ID}`] = true;
    gaCookies(document.cookie).forEach((name) => {
        cookieDomains(location.hostname).forEach((domain) => {
            document.cookie = `${name}=; Max-Age=0; Path=/; Domain=${domain}`;
        });
        document.cookie = `${name}=; Max-Age=0; Path=/`;
    });
}

export function setConsent(choice) {
    memory = choice;
    try {
        localStorage.setItem(KEY, encode(choice));
    } catch {
        // Sin almacenamiento la elección dura lo que dure la pestaña
    }
    if (choice === 'no') {
        forget();
        // Recargar descarga de la memoria el código de Google
        if (loaded) return location.reload();
    }
    listeners.forEach((notify) => notify());
}

function subscribe(notify) {
    listeners.add(notify);
    return () => listeners.delete(notify);
}

// En el servidor vale undefined: el aviso no aparece hasta saber qué se eligió
export const useConsent = () => useSyncExternalStore(subscribe, read, () => undefined);
