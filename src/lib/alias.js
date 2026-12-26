import crypto from 'crypto';

// Nombre estable y anónimo para una cuenta externa: siempre el mismo, sin revelar quién es
export const aliasFor = (id, secret) => `recluta-${crypto.createHmac('sha256', secret).update(`alias:${id}`).digest('hex').slice(0, 10)}`;
