// Permiso para las cookies de Google Analytics. Sin un «sí» guardado y vigente no se carga nada.
export const GA_ID = 'G-TXR29FFVN0';
export const KEY = 'skynet-cookies';
const YEAR = 365 * 24 * 3600 * 1000;

export const encode = (choice, now = Date.now()) => JSON.stringify({ choice, at: now });

// Devuelve 'yes', 'no' o null (sin decidir). Al año se vuelve a preguntar.
export function decode(saved, now = Date.now()) {
    try {
        const { choice, at } = JSON.parse(saved);
        return ['yes', 'no'].includes(choice) && at <= now && now - at < YEAR ? choice : null;
    } catch {
        return null;
    }
}

// Nombres de las cookies que crea Analytics
export const gaCookies = (cookie) =>
    cookie
        .split(';')
        .map((c) => c.split('=')[0].trim())
        .filter((name) => name === '_ga' || name.startsWith('_ga_'));

// El dominio y sus superiores: Google puede haber creado la cookie en cualquiera de ellos
export const cookieDomains = (host) =>
    host
        .split('.')
        .map((_, i, parts) => parts.slice(i).join('.'))
        .slice(0, -1);

// En el ordenador de desarrollo no se mide
export const measurable = (host) => !/^(localhost|127\.|\[::1\])/.test(host);
