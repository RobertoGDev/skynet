import { notFound } from 'next/navigation';
import { invited } from '../../lib/private';
import Vision from './Vision';

export const dynamic = 'force-dynamic';

export default async function VisionPage() {
    if (!(await invited(process.env.SKYNET_VISION))) notFound();
    return (
        <>
            {/* La imagen no sale del dispositivo: corta también las métricas que MediaPipe envía a Google */}
            <meta httpEquiv="Content-Security-Policy" content="connect-src 'self' data: blob:" />
            <meta name="robots" content="noindex, nofollow" />
            <Vision />
        </>
    );
}
