'use client';

import React from 'react';
import Link from 'next/link';
import { Compass, Home, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center p-6 text-center">
      <div className="w-20 h-20 rounded-3xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary mb-6 animate-pulse">
        <Compass className="w-10 h-10" />
      </div>

      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface-secondary border border-border text-xs font-mono text-muted mb-4">
        <span>HTTP 404</span>
        <span>&bull;</span>
        <span>Wellbore Off-Target</span>
      </div>

      <h1 className="text-3xl sm:text-4xl font-black text-foreground tracking-tight mb-2">
        Coordinates Not Found
      </h1>
      <p className="text-sm text-muted max-w-md mb-8 leading-relaxed">
        The requested drilling telemetry trajectory, log dossier, or application module does not exist or has been relocated in the field database.
      </p>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Link href="/dashboard">
          <Button className="font-semibold shadow-sm">
            <Home className="w-4 h-4 mr-2" />
            Return to Dashboard
          </Button>
        </Link>
        <Button
          variant="secondary"
          onClick={() => {
            if (typeof window !== 'undefined' && window.history.length > 1) {
              window.history.back();
            } else {
              window.location.href = '/dashboard';
            }
          }}
          className="font-medium"
        >
          <ArrowLeft className="w-4 h-4 mr-1.5" />
          Go Back
        </Button>
      </div>
    </div>
  );
}
