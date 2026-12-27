// ¿Está el nombre en la lista separada por comas? Sin lista o sin nombre, no.
export const listed = (list, name) => Boolean(name) && (list ?? '').split(',').some((item) => item.trim() === name);
