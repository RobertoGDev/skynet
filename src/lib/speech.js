// Deja un texto listo para leerse en voz alta: fuera formato, símbolos y emojis
export const plain = (text) =>
    String(text)
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/^\s*(?:[-+*•>]|#{1,6}|\d+[.)])\s+/gm, '')
        .replace(/[*_`~#|<>[\]{}\\^=•]+/g, '')
        .replace(/\p{Extended_Pictographic}\uFE0F?/gu, '')
        .replace(/\s*[—–]\s*/g, ', ')
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/ +([,.;:!?])/g, '$1')
        .trim();

// Frase inicial y resto: la primera suena enseguida mientras se prepara lo demás
export function phrases(text) {
    const clean = plain(text).replace(/\s+/g, ' ');
    const cut = clean.slice(12).search(/[.!?…](?=\s)/);
    if (cut < 0 || clean.length - cut < 40) return clean ? [clean] : [];
    return [clean.slice(0, cut + 13).trim(), clean.slice(cut + 13).trim()].filter(Boolean);
}
