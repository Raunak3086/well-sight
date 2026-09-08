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
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="flex items-center gap-3 text-slate-600 font-medium">
          <div className="w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
          <span>Verifying session...</span>
        </div>
      </div>
    );
  }

  if (!authorized) {
    return null;
  }

  return <>{children}</>;
}
