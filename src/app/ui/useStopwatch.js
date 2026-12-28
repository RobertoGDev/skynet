import { useEffect, useState } from 'react';

// Segundos jugados: se para con `running` en false y con la pestaña oculta
export function useStopwatch(running) {
    const [seconds, setSeconds] = useState(0);
    useEffect(() => {
        if (!running) return;
        const id = setInterval(() => !document.hidden && setSeconds((n) => n + 1), 1000);
        return () => clearInterval(id);
    }, [running]);
    return seconds;
}
