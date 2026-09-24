'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, User, Eye, EyeOff, Crosshair, ArrowRight, ShieldCheck } from 'lucide-react';
import { setToken } from '@/lib/auth';
import { formatApiErrorDetail } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
      const res = await fetch(`${apiBase}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(formatApiErrorDetail(body.detail, 'Invalid username or password'));
      }

      const data = await res.json();
      setToken(data.access_token);
      router.push('/dashboard');
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Login failed. Please check your credentials and try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDemoFill = (demoUser: string, demoPass: string) => {
    setUsername(demoUser);
    setPassword(demoPass);
    setError('');
  };

  return (
    <div className="min-h-screen bg-background flex flex-col justify-center items-center p-4 sm:p-6 transition-colors relative overflow-hidden">
      {/* Subtle ambient gradient lighting */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-primary/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-10 right-10 w-80 h-80 bg-accent/10 rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 bg-surface/90 backdrop-blur-xl rounded-2xl shadow-modal max-w-md w-full border border-default p-6 sm:p-8 animate-scale-in">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary to-blue-700 text-white flex items-center justify-center mb-3 shadow-xs ring-4 ring-primary/15">
            <Crosshair className="w-6 h-6 stroke-[2.2]" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-medium bg-primary/10 text-primary border border-primary/20 mb-2">
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
            eRTMAC Intelligence
          </div>
          <h1 className="text-2xl font-bold text-heading tracking-tight">
            Sign in to NWIS
          </h1>
          <p className="text-xs text-muted mt-1 max-w-xs">
            Nearby Wells Intelligence & Decision Support Platform
          </p>
        </div>

        {/* Error Notification */}
        {error && (
          <div className="mb-5">
            <Alert variant="danger" title="Authentication error" onClose={() => setError('')}>
              {error}
            </Alert>
          </div>
        )}

        {/* Form Fields */}
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="label" htmlFor="username">
              Username
            </label>
            <Input
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. admin or engineer"
              icon={<User className="w-4 h-4" />}
              required
              autoComplete="username"
            />
          </div>

          <div>
            <label className="label" htmlFor="password">
              Password
            </label>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                icon={<Lock className="w-4 h-4" />}
                required
                autoComplete="current-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-muted hover:text-heading"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="md"
            isLoading={loading}
            className="w-full mt-2 font-semibold shadow-xs"
            rightIcon={<ArrowRight className="w-4 h-4" />}
          >
            Sign In to Console
          </Button>
        </form>

        {/* Demo Credentials Quick-Fill Cards */}
        <div className="mt-6 pt-5 border-t border-default/70">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted font-mono">
              Quick Demo Accounts
            </span>
            <span className="text-[10px] text-muted flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-emerald-500" />
              Pre-configured
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleDemoFill('admin', 'admin123')}
              className="p-2.5 rounded-xl border border-default bg-surface-subtle hover:bg-surface hover:border-primary/40 transition-all text-left group cursor-pointer active:scale-98"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-heading group-hover:text-primary transition-colors">
                  admin
                </span>
                <Badge variant="info" size="sm">Admin</Badge>
              </div>
              <p className="text-[11px] font-mono text-muted mt-1">pass: admin123</p>
            </button>

            <button
              type="button"
              onClick={() => handleDemoFill('engineer', 'drill2024')}
              className="p-2.5 rounded-xl border border-default bg-surface-subtle hover:bg-surface hover:border-primary/40 transition-all text-left group cursor-pointer active:scale-98"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-heading group-hover:text-primary transition-colors">
                  engineer
                </span>
                <Badge variant="success" size="sm">Engineer</Badge>
              </div>
              <p className="text-[11px] font-mono text-muted mt-1">pass: drill2024</p>
            </button>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="mt-8 text-center text-xs text-muted flex flex-col items-center gap-1">
        <span>© 2026 Oil India Limited — eRTMAC Decision Support System</span>
        <span className="text-[11px] text-muted/70 font-mono">Assam Basin Assessment Corridor • v2.6.0</span>
      </footer>
    </div>
  );
}
