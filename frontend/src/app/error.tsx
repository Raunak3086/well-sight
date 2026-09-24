'use client';

import React, { useEffect } from 'react';
import { AlertOctagon, RotateCcw, Home } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Unhandled application error:', error);
  }, [error]);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center p-6 text-center">
      <div className="w-20 h-20 rounded-3xl bg-danger-500/10 border border-danger-500/20 flex items-center justify-center text-danger-500 mb-6">
        <AlertOctagon className="w-10 h-10" />
      </div>

      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-danger-500/10 border border-danger-500/20 text-xs font-mono text-danger-500 mb-4">
        <span>Application Exception</span>
        {error.digest && (
          <>
            <span>&bull;</span>
            <span>Ref: {error.digest}</span>
          </>
        )}
      </div>

      <h1 className="text-2xl sm:text-3xl font-black text-foreground tracking-tight mb-2">
        Operational Telemetry Interrupted
      </h1>
      <p className="text-xs sm:text-sm text-muted max-w-md mb-8 leading-relaxed">
        {error.message || 'An unexpected rendering or API synchronization error occurred in this workspace module.'}
      </p>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button onClick={() => reset()} className="font-semibold shadow-sm">
          <RotateCcw className="w-4 h-4 mr-2" />
          Attempt Auto-Recovery
        </Button>
        <Link href="/dashboard">
          <Button variant="secondary" className="font-medium">
            <Home className="w-4 h-4 mr-1.5" />
            Dashboard
          </Button>
        </Link>
      </div>
    </div>
  );
}
