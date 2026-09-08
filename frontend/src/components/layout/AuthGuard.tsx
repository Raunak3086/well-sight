'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();

  useEffect(() => {
    const token = localStorage.getItem('nwis_token');
    if (!token) {
      router.replace('/login');
    }
  }, [router]);

  // Render children optimistically — the redirect will fire if no token
  return <>{children}</>;
}
