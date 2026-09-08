'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, User, AlertCircle, Loader2 } from 'lucide-react';
import { setToken } from '@/lib/auth';

/**
 * Login page component for eRTMAC-NWIS platform.
 * Features a light-theme authentication card with demo credentials and error handling.
 */
export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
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
        throw new Error(body.detail || 'Invalid username or password');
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
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-slate-50 flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="bg-white rounded-2xl shadow-modal max-w-md w-full border border-default-border p-6 sm:p-8">
        {/* Logo Section */}
        <div className="flex flex-col items-center text-center mb-8">
          <div className="w-14 h-14 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center mb-4 shadow-xs">
            <span className="text-primary font-bold text-2xl">N</span>
          </div>
          <h1 className="text-2xl font-bold text-heading tracking-tight">NWIS</h1>
          <p className="text-sm text-muted mt-1">Nearby Wells Intelligence System</p>
        </div>

        {/* Error Notification */}
        {error && (
          <div className="p-3.5 bg-danger-light border border-danger-border rounded-lg text-danger-text text-sm flex items-start gap-2.5 mb-5 animate-in fade-in duration-200">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span className="leading-snug">{error}</span>
          </div>
        )}

        {/* Form Fields */}
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="label" htmlFor="username">
              Username
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-muted">
                <User size={18} />
              </div>
              <input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="input-field pl-10"
                placeholder="Enter username"
                required
                autoComplete="username"
              />
            </div>
          </div>

          <div>
            <label className="label" htmlFor="password">
              Password
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-muted">
                <Lock size={18} />
              </div>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input-field pl-10"
                placeholder="Enter password"
                required
                autoComplete="current-password"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full py-2.5 text-sm font-medium flex items-center justify-center gap-2 mt-6 shadow-sm hover:shadow transition-all duration-150"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Signing in...</span>
              </>
            ) : (
              'Sign In'
            )}
          </button>
        </form>

        {/* Demo Credentials Section */}
        <div className="mt-6 pt-5 border-t border-default-border">
          <div className="bg-surface rounded-lg p-3.5 border border-default-border text-xs text-muted">
            <p className="font-semibold text-heading mb-1.5">Demo Credentials:</p>
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => handleDemoFill('admin', 'admin123')}
                className="text-left hover:text-primary transition-colors flex items-center justify-between group cursor-pointer"
                title="Click to autofill"
              >
                <span>
                  <strong className="text-heading font-medium">admin</strong> / admin123 (Admin)
                </span>
                <span className="text-[11px] text-primary opacity-0 group-hover:opacity-100 transition-opacity">
                  Use &rarr;
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleDemoFill('engineer', 'drill2024')}
                className="text-left hover:text-primary transition-colors flex items-center justify-between group cursor-pointer"
                title="Click to autofill"
              >
                <span>
                  <strong className="text-heading font-medium">engineer</strong> / drill2024 (Engineer)
                </span>
                <span className="text-[11px] text-primary opacity-0 group-hover:opacity-100 transition-opacity">
                  Use &rarr;
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Decorative Footer */}
      <footer className="mt-8 text-center text-xs text-muted">
        © 2026 Oil India Limited — eRTMAC Platform
      </footer>
    </div>
  );
}
