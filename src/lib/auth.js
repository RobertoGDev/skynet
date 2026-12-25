import crypto from 'crypto';
import CredentialsProvider from 'next-auth/providers/credentials';
import { verifyUser } from '../db/dbInit';
import { rateLimit } from './rateLimit';

// En producción el secreto es obligatorio. En desarrollo se genera uno temporal
// (las sesiones se invalidan al reiniciar el servidor).
function resolveSecret() {
  if (process.env.NEXTAUTH_SECRET) return process.env.NEXTAUTH_SECRET;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('NEXTAUTH_SECRET no está definido');
  }
  if (!globalThis.__skynetDevSecret) {
    console.warn('[skynet] NEXTAUTH_SECRET no definido: se usa un secreto temporal de desarrollo.');
    globalThis.__skynetDevSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalThis.__skynetDevSecret;
}

export const authOptions = {
  providers: [
    CredentialsProvider({
      name: 'Skynet Access Portal',
      credentials: {
        username: { label: 'Identificador', type: 'text', placeholder: 'TECH-COM ID' },
        password: { label: 'Código de acceso', type: 'password', placeholder: 'CÓDIGO DE ACCESO' },
      },
      async authorize(credentials, req) {
        const username = typeof credentials?.username === 'string' ? credentials.username.trim() : '';
        const password = typeof credentials?.password === 'string' ? credentials.password : '';
        if (!username || !password || username.length > 64 || password.length > 128) {
          return null;
        }

        // 5 intentos cada 15 minutos por visitante (IP que pone nginx), para que nadie deje
        // fuera a los demás; y un tope amplio por cuenta contra ataques desde muchas IP
        const visitor = req?.headers?.['x-real-ip'] ?? 'local';
        if (!rateLimit(`login:${visitor}:${username}`, 5, 15 * 60_000) || !rateLimit(`login:${username}`, 100, 15 * 60_000)) {
          console.warn(`Demasiados intentos de acceso para ${username}`);
          return null;
        }

        const user = verifyUser(username, password);
        if (!user) {
          console.log('Credenciales inválidas');
          return null;
        }

        return {
          id: user.id.toString(),
          name: user.username,
          rank: user.rank,
          accessLevel: user.accessLevel,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.rank = user.rank;
        token.accessLevel = user.accessLevel;
      }
      return token;
    },
    async session({ session, token }) {
      session.user.id = token.sub;
      session.user.rank = token.rank;
      session.user.accessLevel = token.accessLevel;
      return session;
    },
  },
  pages: {
    signIn: '/login',
  },
  session: {
    strategy: 'jwt',
    maxAge: 30 * 60, // 30 minutos
  },
  secret: resolveSecret(),
};
