'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { getToken, isTokenExpired, validateSessionWithBackend, removeToken } from '@/lib/auth';

export function AuthGuard({
  children,
  requiredRole,
}: {
  children: React.ReactNode;
  requiredRole?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [authorized, setAuthorized] = useState<boolean | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function checkAuth() {
      const token = getToken();
      if (!token || isTokenExpired()) {
        removeToken();
        if (isMounted) {
          setAuthorized(false);
          router.replace('/login');
        }
        return;
      }

      const { valid, user } = await validateSessionWithBackend();
      if (!valid) {
        removeToken();
        if (isMounted) {
          setAuthorized(false);
          router.replace('/login');
        }
        return;
      }

      if (requiredRole && user?.role !== requiredRole) {
        if (isMounted) {
          setAuthorized(false);
          router.replace('/dashboard');
        }
        return;
      }

      if (isMounted) {
        setAuthorized(true);
      }
    }

    checkAuth();

    return () => {
      isMounted = false;
    };
  }, [router, pathname, requiredRole]);

  if (authorized === null) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
        <div className="flex flex-col items-center gap-4 text-muted font-medium">
          <div className="h-10 w-10 rounded-2xl border border-primary/20 bg-primary/10 flex items-center justify-center">
            <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
          <span className="text-sm">Verifying secure session...</span>
        </div>
      </div>
    );
  }

  if (!authorized) {
    return null;
  }

  return <>{children}</>;
}
