import { getServerSession } from 'next-auth';
import { authOptions } from './auth';

// Devuelve el usuario de la sesión o null si no hay sesión válida.
export async function getAuthUser() {
  const session = await getServerSession(authOptions);
  return session?.user?.name ? session.user : null;
}
