'use client';

import { useLayoutEffect } from 'react';
import { useTimeline } from '../context/useTimeline';

// Aplica la skin de la línea temporal elegida a toda la página
export default function TimelineSkin() {
    const timeline = useTimeline();
    useLayoutEffect(() => {
        document.documentElement.dataset.skin = timeline;
    }, [timeline]);
    return null;
}
