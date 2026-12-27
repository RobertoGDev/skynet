import { redirect } from 'next/navigation';
import { getAuthUser } from '../../lib/apiGuard';
import Vision from './Vision';

export const dynamic = 'force-dynamic';

// Solo se puede conectar con esta web y con las estadísticas, que se cargan si se aceptan.
// Así la imagen no sale del dispositivo y se cortan las métricas que MediaPipe envía a Google.
const POLICY = "connect-src 'self' data: blob: https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com";

export default async function VisionPage() {
    if (!(await getAuthUser())) redirect('/login');
    return (
        <>
            <meta httpEquiv="Content-Security-Policy" content={POLICY} />
            <Vision />
        </>
    );
}
