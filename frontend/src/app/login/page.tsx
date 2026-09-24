'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Lock,
  User,
  Eye,
  EyeOff,
  Crosshair,
  ArrowRight,
  ShieldCheck,
  Shield,
  Sparkles,
  Mail,
  Check,
  X,
  AlertCircle,
} from 'lucide-react';
import { setToken } from '@/lib/auth';
import { formatApiErrorDetail } from '@/lib/api';

type AuthMode = 'login' | 'signup';

interface PasswordRequirement {
  label: string;
  test: (password: string) => boolean;
}

const passwordRequirements: PasswordRequirement[] = [
  { label: 'At least 8 characters', test: (pwd) => pwd.length >= 8 },
  { label: 'One uppercase letter', test: (pwd) => /[A-Z]/.test(pwd) },
  { label: 'One lowercase letter', test: (pwd) => /[a-z]/.test(pwd) },
  { label: 'One number', test: (pwd) => /\d/.test(pwd) },
];

export default function LoginPage() {
  const [mode, setMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('engineer');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setInfoMessage('');

    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
      const res = await fetch(`${apiBase}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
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

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    if (!passwordRequirements.every((r) => r.test(password))) {
      setError('Please satisfy all password complexity requirements.');
      return;
    }

    setLoading(true);
    // Simulate signup request, then offer demo or switch to login
    await new Promise((resolve) => setTimeout(resolve, 800));
    setLoading(false);
    setInfoMessage(
      `Account request for '${username.trim()}' logged for role [${role}]. You can sign in using demo accounts or credentials provisioned by OIL admin.`
    );
    setMode('login');
  };

  const handleDemoFill = (demoUser: string, demoPass: string) => {
    setUsername(demoUser);
    setPassword(demoPass);
    setError('');
    setInfoMessage('');
    if (mode !== 'login') setMode('login');
  };

  const getPasswordStrength = (pwd: string) => {
    const passed = passwordRequirements.filter((r) => r.test(pwd)).length;
    if (passed === 0) return { strength: 0, label: '', color: '' };
    if (passed <= 2) return { strength: 35, label: 'Fair', color: 'bg-amber-400' };
    if (passed === 3) return { strength: 70, label: 'Good', color: 'bg-blue-400' };
    return { strength: 100, label: 'Strong', color: 'bg-emerald-400' };
  };

  const pwdStrength = getPasswordStrength(password);

  return (
    <div className="min-h-screen relative flex flex-col items-center justify-center p-4 sm:p-6 overflow-hidden select-none">
      {/* Fractal Glass Background */}
      <div
        className="absolute inset-0 bg-cover bg-center bg-no-repeat transition-all duration-1000 scale-105"
        style={{
          backgroundImage:
            "url('https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Fractal%20Glass%20-%204.jpg-m0AGFq8cSUKl8bpkwATMUJsUJokLwH.jpeg')",
        }}
      />

      {/* Atmospheric dark contrast overlays */}
      <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-[1px]" />
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-slate-950/30" />

      {/* Main Frosted Glass Authentication Card */}
      <div className="relative z-10 w-full max-w-[460px] my-auto">
        <div className="relative rounded-3xl p-6 sm:p-8 backdrop-blur-2xl bg-white/10 border border-white/20 shadow-[0_20px_50px_rgba(0,0,0,0.5)]">
          {/* Inner specular highlight gradient */}
          <div className="absolute inset-0 bg-gradient-to-br from-white/20 via-white/5 to-transparent rounded-3xl pointer-events-none" />

          {/* Brand Header */}
          <div className="relative flex flex-col items-center text-center mb-6">
            <div className="relative w-14 h-14 rounded-2xl bg-white/15 backdrop-blur-md border border-white/30 text-white flex items-center justify-center mb-3 shadow-lg shadow-black/20 ring-4 ring-white/10">
              <Crosshair className="w-7 h-7 stroke-[2.2]" />
              <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-emerald-400 ring-2 ring-slate-900" />
            </div>

            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-white/10 text-white/90 border border-white/20 mb-2 backdrop-blur-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              eRTMAC-NWIS Intelligence
            </div>

            <h1 className="text-2xl font-bold text-white tracking-tight">
              {mode === 'login' ? 'Sign in to Console' : 'Create Operator Account'}
            </h1>
            <p className="text-xs text-white/70 mt-1 max-w-xs leading-relaxed">
              {mode === 'login'
                ? 'Nearby Wells Intelligence & Ahead-of-Bit Decision Support Platform'
                : 'Request operator credentials for the Assam Basin corridor'}
            </p>
          </div>

          {/* Error Notification */}
          {error && (
            <div className="relative mb-5 p-3 rounded-2xl bg-rose-500/25 border border-rose-500/40 text-rose-100 text-xs flex items-start gap-2.5 backdrop-blur-md animate-in fade-in-50">
              <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
              <div className="flex-1 leading-relaxed">{error}</div>
              <button
                type="button"
                onClick={() => setError('')}
                className="text-rose-200 hover:text-white p-0.5"
                aria-label="Dismiss error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Success / Info Notification */}
          {infoMessage && (
            <div className="relative mb-5 p-3 rounded-2xl bg-emerald-500/25 border border-emerald-500/40 text-emerald-100 text-xs flex items-start gap-2.5 backdrop-blur-md animate-in fade-in-50">
              <Check className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
              <div className="flex-1 leading-relaxed">{infoMessage}</div>
              <button
                type="button"
                onClick={() => setInfoMessage('')}
                className="text-emerald-200 hover:text-white p-0.5"
                aria-label="Dismiss message"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Login Mode Form */}
          {mode === 'login' && (
            <form onSubmit={handleLogin} className="relative space-y-4">
              <div>
                <label className="block text-[11px] font-semibold text-white/80 uppercase tracking-wider mb-1.5" htmlFor="username">
                  Operator Username
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/50 w-4 h-4" />
                  <input
                    id="username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. admin, engineer, or analyst"
                    required
                    autoComplete="username"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/10 border border-white/20 text-white placeholder:text-white/40 text-xs sm:text-sm focus:outline-none focus:border-white/50 focus:ring-2 focus:ring-white/20 transition-all backdrop-blur-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-white/80 uppercase tracking-wider mb-1.5" htmlFor="password">
                  Security Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/50 w-4 h-4" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    required
                    autoComplete="current-password"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-white/10 border border-white/20 text-white placeholder:text-white/40 text-xs sm:text-sm focus:outline-none focus:border-white/50 focus:ring-2 focus:ring-white/20 transition-all backdrop-blur-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-white/50 hover:text-white transition-colors"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 h-11 rounded-xl bg-white/20 hover:bg-white/30 active:scale-[0.99] text-white border border-white/30 hover:border-white/40 font-semibold text-xs sm:text-sm transition-all duration-200 backdrop-blur-md shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                    Authenticating Console...
                  </span>
                ) : (
                  <>
                    <span>Authenticate & Launch Console</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setError('');
                    setInfoMessage('');
                  }}
                  className="text-xs text-white/70 hover:text-white transition-colors underline-offset-4 hover:underline"
                >
                  Need operator access? Request an account
                </button>
              </div>
            </form>
          )}

          {/* Signup Mode Form */}
          {mode === 'signup' && (
            <form onSubmit={handleSignup} className="relative space-y-3.5">
              <div>
                <label className="block text-[11px] font-semibold text-white/80 uppercase tracking-wider mb-1" htmlFor="fullName">
                  Full Name
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/50 w-4 h-4" />
                  <input
                    id="fullName"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    required
                    className="w-full pl-10 pr-4 py-2 rounded-xl bg-white/10 border border-white/20 text-white placeholder:text-white/40 text-xs focus:outline-none focus:border-white/50 focus:ring-2 focus:ring-white/20 transition-all backdrop-blur-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-white/80 uppercase tracking-wider mb-1" htmlFor="signup-username">
                  Desired Username
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/50 w-4 h-4" />
                  <input
                    id="signup-username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. drilling_eng_04"
                    required
                    className="w-full pl-10 pr-4 py-2 rounded-xl bg-white/10 border border-white/20 text-white placeholder:text-white/40 text-xs focus:outline-none focus:border-white/50 focus:ring-2 focus:ring-white/20 transition-all backdrop-blur-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-white/80 uppercase tracking-wider mb-1" htmlFor="role-select">
                  Assigned Platform Scope
                </label>
                <select
                  id="role-select"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-900/80 border border-white/20 text-white text-xs focus:outline-none focus:border-white/50 transition-all cursor-pointer font-medium"
                >
                  <option value="engineer" className="bg-slate-900 text-white">Engineer (Drilling operations, simulator, ingest)</option>
                  <option value="analyst" className="bg-slate-900 text-white">Analyst (Read-only maps, GraphRAG & assessments)</option>
                  <option value="admin" className="bg-slate-900 text-white">Administrator (Full RBAC security privileges)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-white/80 uppercase tracking-wider mb-1" htmlFor="signup-password">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/50 w-4 h-4" />
                  <input
                    id="signup-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create security password"
                    required
                    className="w-full pl-10 pr-10 py-2 rounded-xl bg-white/10 border border-white/20 text-white placeholder:text-white/40 text-xs focus:outline-none focus:border-white/50 focus:ring-2 focus:ring-white/20 transition-all backdrop-blur-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-white/50 hover:text-white"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {password && (
                  <div className="mt-2 space-y-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-white/60">Password strength:</span>
                      <span className="font-semibold text-white/90">{pwdStrength.label}</span>
                    </div>
                    <div className="w-full bg-white/10 rounded-full h-1">
                      <div
                        className={`h-1 rounded-full transition-all duration-300 ${pwdStrength.color}`}
                        style={{ width: `${pwdStrength.strength}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-white/80 uppercase tracking-wider mb-1" htmlFor="confirm-password">
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/50 w-4 h-4" />
                  <input
                    id="confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    required
                    className="w-full pl-10 pr-10 py-2 rounded-xl bg-white/10 border border-white/20 text-white placeholder:text-white/40 text-xs focus:outline-none focus:border-white/50 focus:ring-2 focus:ring-white/20 transition-all backdrop-blur-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-white/50 hover:text-white"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 h-10 rounded-xl bg-white/20 hover:bg-white/30 text-white border border-white/30 font-semibold text-xs transition-all duration-200 backdrop-blur-md shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {loading ? 'Submitting Request...' : 'Submit Operator Request'}
              </button>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                    setInfoMessage('');
                  }}
                  className="text-xs text-white/70 hover:text-white transition-colors underline-offset-4 hover:underline"
                >
                  Already registered? Back to Sign In
                </button>
              </div>
            </form>
          )}

          {/* Demo Credentials Quick-Fill Cards */}
          <div className="relative mt-6 pt-5 border-t border-white/15">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/70 font-mono">
                Instant Demo Credentials
              </span>
              <span className="text-[10px] text-white/80 flex items-center gap-1 font-mono">
                <ShieldCheck className="w-3 h-3 text-emerald-400" />
                Pre-seeded
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleDemoFill('admin', 'admin123')}
                className="p-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/15 hover:border-white/30 transition-all text-left group cursor-pointer active:scale-95 backdrop-blur-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white group-hover:text-emerald-300 transition-colors">
                    admin
                  </span>
                  <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-white/10 text-white/80">Admin</span>
                </div>
                <p className="text-[10px] font-mono text-white/60 mt-1 truncate">admin123</p>
              </button>

              <button
                type="button"
                onClick={() => handleDemoFill('engineer', 'drill2024')}
                className="p-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/15 hover:border-white/30 transition-all text-left group cursor-pointer active:scale-95 backdrop-blur-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white group-hover:text-emerald-300 transition-colors">
                    engineer
                  </span>
                  <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300">Ops</span>
                </div>
                <p className="text-[10px] font-mono text-white/60 mt-1 truncate">drill2024</p>
              </button>

              <button
                type="button"
                onClick={() => handleDemoFill('analyst', 'data2024')}
                className="p-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/15 hover:border-white/30 transition-all text-left group cursor-pointer active:scale-95 backdrop-blur-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white group-hover:text-emerald-300 transition-colors">
                    analyst
                  </span>
                  <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-blue-500/20 text-blue-300">Read</span>
                </div>
                <p className="text-[10px] font-mono text-white/60 mt-1 truncate">data2024</p>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Frosted Glass Footer Badge */}
      <footer className="relative z-10 mt-6 select-none">
        <div className="backdrop-blur-md bg-white/10 border border-white/20 rounded-2xl px-6 py-2.5 shadow-lg">
          <p className="text-xs text-white/80 text-center font-mono">
            © 2026 Oil India Limited • <span className="text-white/95 font-semibold">eRTMAC-NWIS Decision Console</span> • v2.6
          </p>
        </div>
      </footer>
    </div>
  );
}
