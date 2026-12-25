'use client';

import { useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';

// Pantallas con sesión: true cuando se puede mostrar
export function useGuard() {
    const { status } = useSession();
    const router = useRouter();
    useEffect(() => {
        if (status === 'unauthenticated') router.push('/login');
    }, [status, router]);
    return status === 'authenticated';
}
