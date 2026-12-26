'use client';

import { useEffect, useRef } from 'react';

// Icono 3D decorativo: 'gun', 'build', 'keys', 'door' o 'head' (con el modelo de la unidad)
export default function Mini({ kind, model, phase = 0, className }) {
    const canvas = useRef(null);
    useEffect(() => {
        let stop = null, gone = false;
        import('./mini').then(({ mountMini }) => {
            if (!gone) stop = mountMini(canvas.current, kind, { model, phase });
        });
        return () => {
            gone = true;
            stop?.();
        };
    }, [kind, model, phase]);
    return <canvas ref={canvas} className={className} aria-hidden="true" />;
}
