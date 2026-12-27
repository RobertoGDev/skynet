import { getAuthUser } from './apiGuard';
import { listed } from './listed';

// Funciones en pruebas: solo las cuentas de la variable (separadas por comas). Sin variable, nadie.
export const invited = async (list) => listed(list, (await getAuthUser())?.name);
