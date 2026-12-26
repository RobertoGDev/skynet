import crypto from 'crypto';
import CredentialsProvider from 'next-auth/providers/credentials';
import GoogleProvider from 'next-auth/providers/google';
import { verifyUser } from '../db/dbInit';
import { aliasFor } from './alias';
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

const secret = resolveSecret();

// Acceso con Google, solo si hay credenciales. Entra como invitado y con un alias:
// ni el nombre ni el correo se guardan ni viajan en la sesión.
const google = process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
  ? [
      GoogleProvider({
        clientId: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        authorization: { params: { scope: 'openid email', prompt: 'select_account' } },
        checks: ['pkce', 'state', 'nonce'],
        profile: ({ sub }) => ({ id: `google:${sub}`, name: aliasFor(sub, secret), rank: 'guest', accessLevel: 1 }),
      }),
    ]
  : [];

export const authOptions = {
  providers: [
    ...google,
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
    signIn: ({ account, profile }) => account?.provider !== 'google' || profile?.email_verified === true,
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
    error: '/login',
  },
  session: {
    strategy: 'jwt',
    maxAge: 30 * 60, // 30 minutos
  },
  secret,
};
