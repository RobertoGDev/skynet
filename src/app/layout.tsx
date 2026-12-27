import type { Metadata } from 'next';
import { LanguageProvider } from './context/LanguageContext';
import { AudioProvider } from './context/AudioContext';
    import { AIProvider } from './context/AIContext';
import { AuthProvider } from './components/AuthProvider';
import CookieNotice from './components/CookieNotice';
import TimelineSkin from './components/TimelineSkin';
import 'leaflet/dist/leaflet.css';
import './globals.css';

const TITLE = 'Skynet Defense System';
const ABOUT = 'Entra en Skynet: consola de arranque con voz, un T-800 en 3D, chat con la IA y juegos en tu navegador. Proyecto fan no oficial.';
const COVER = { url: '/images/compartir.jpg', width: 1200, height: 630, alt: 'Busto metálico de un T-800 con los ojos rojos junto al título Skynet y la pregunta «¿Te atreves a entrar?»' };

export const metadata: Metadata = {
    metadataBase: new URL('https://skynet.robertog.dev'),
    title: TITLE,
    description: ABOUT,
    // Vista previa al compartir el enlace en LinkedIn, X, WhatsApp…
    openGraph: { type: 'website', siteName: 'Skynet', locale: 'es_ES', url: '/', title: TITLE, description: ABOUT, images: [COVER] },
    twitter: { card: 'summary_large_image', title: TITLE, description: ABOUT, images: [COVER] },
    icons: {
        icon: [
            { url: '/images/icon/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
            { url: '/images/icon/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
            { url: '/images/icon/favicon.ico', sizes: '48x48', type: 'image/x-icon' }
        ],
        apple: [
            { url: '/images/icon/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }
        ],
        other: [
            { url: '/images/icon/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
            { url: '/images/icon/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' }
        ]
    },
    manifest: '/images/icon/site.webmanifest'
};

export default function RootLayout({
    children
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <html lang="es">
            <body suppressHydrationWarning={true} className="antialiased bg-black text-white">
                <TimelineSkin />
                <AuthProvider>
                    <LanguageProvider>
                        <AudioProvider>
                            <CookieNotice />
                            <AIProvider>{children}</AIProvider>
                        </AudioProvider>
                    </LanguageProvider>
                </AuthProvider>
            </body>
        </html>
    );
}
