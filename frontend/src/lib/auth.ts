/**
 * Centralized authentication helpers for NWIS frontend.
 */

export interface JWTPayload {
  sub: string;
  role: string;
  exp: number;
}

const TOKEN_KEY = 'nwis_token';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(TOKEN_KEY, token);
  // Also set cookie so Next.js middleware can inspect on SSR/routing
  document.cookie = `${TOKEN_KEY}=${encodeURIComponent(token)}; path=/; SameSite=Lax`;
}

export function removeToken(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(TOKEN_KEY);
  document.cookie = `${TOKEN_KEY}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
}

export function decodeToken(token?: string | null): JWTPayload | null {
  const t = token ?? getToken();
  if (!t) return null;
  try {
    const parts = t.split('.');
    if (parts.length < 2) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
}

export function isTokenExpired(payload?: JWTPayload | null): boolean {
  const p = payload ?? decodeToken();
  if (!p || !p.exp) return true;
  // Exp is in seconds
  return Date.now() >= p.exp * 1000;
}

export function getRole(): string | null {
  const payload = decodeToken();
  return payload?.role ?? null;
}

export function isAdmin(): boolean {
  return getRole() === 'admin';
}

export async function validateSessionWithBackend(): Promise<{ valid: boolean; user?: JWTPayload }> {
  const token = getToken();
  if (!token) return { valid: false };

  const payload = decodeToken(token);
  if (!payload || isTokenExpired(payload)) {
    removeToken();
    return { valid: false };
  }

  try {
    const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
    const res = await fetch(`${apiBase}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      removeToken();
      return { valid: false };
    }
    const user = await res.json();
    return { valid: true, user };
  } catch {
    // If backend is momentarily unreachable, fall back to valid unexpired token
    return { valid: !isTokenExpired(payload), user: payload };
  }
}
