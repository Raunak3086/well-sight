'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Search, Bell, User, LogOut, X } from 'lucide-react';
import { getActiveAlerts } from '@/lib/api';
import type { Alert } from '@/lib/types';

export function Topbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [alertCount, setAlertCount] = useState(0);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [showAlerts, setShowAlerts] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [userName, setUserName] = useState('Drilling Engineer');
  const [userRole, setUserRole] = useState('OIL India');
  const [searchQuery, setSearchQuery] = useState('');
  const alertsRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  // Fetch user info from JWT stored in localStorage
  useEffect(() => {
    try {
      const token = localStorage.getItem('nwis_token');
      if (token) {
        // JWT payload is base64-encoded in the middle segment
        const payload = JSON.parse(atob(token.split('.')[1]));
        if (payload.sub) setUserName(payload.sub);
        if (payload.role) setUserRole(payload.role);
      }
    } catch {
      // Ignore JWT decode errors — keep defaults
    }
  }, []);

  const fetchAlerts = useCallback(async () => {
    try {
      const activeAlerts = await getActiveAlerts();
      setAlerts(activeAlerts);
      setAlertCount(activeAlerts.length);
    } catch {
      // Silent fail — alerts are non-critical
    }
  }, []);

  useEffect(() => {
    fetchAlerts();
    const interval = setInterval(fetchAlerts, 30000);
    return () => clearInterval(interval);
  }, [fetchAlerts]);

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (alertsRef.current && !alertsRef.current.contains(e.target as Node)) {
        setShowAlerts(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setShowUserMenu(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('nwis_token');
    router.replace('/login');
  };

  const handleSearch = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && searchQuery.trim()) {
      router.push(`/chat?query=${encodeURIComponent(searchQuery.trim())}`);
      setSearchQuery('');
    }
  };

  const formatPathname = (path: string) => {
    if (path === '/') return 'Dashboard';
    return path
      .split('/')
      .filter(Boolean)
      .map(part => part.charAt(0).toUpperCase() + part.slice(1).replace(/-/g, ' '))
      .join(' / ');
  };

  const getSeverityDot = (severity: string) => {
    switch (severity) {
      case 'critical': return 'bg-red-500';
      case 'high': return 'bg-orange-500';
      case 'medium': return 'bg-yellow-500';
      default: return 'bg-slate-400';
    }
  };

  return (
    <header className="h-16 bg-white/80 backdrop-blur-md border-b border-slate-200 sticky top-0 z-10 flex items-center justify-between px-6 shrink-0">
      {/* Left: Page Title */}
      <div className="text-sm font-medium text-slate-600 capitalize">
        {formatPathname(pathname)}
      </div>

      {/* Center: Search */}
      <div className="flex-1 max-w-[320px] mx-4 hidden md:block">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search wells, formations, events..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            onKeyDown={handleSearch}
            className="w-full bg-slate-100 text-sm text-slate-900 rounded-lg pl-9 pr-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:bg-white transition-all"
          />
        </div>
      </div>

      {/* Right: Notifications + User */}
      <div className="flex items-center gap-4">

        {/* Notification Bell */}
        <div className="relative" ref={alertsRef}>
          <button
            onClick={() => setShowAlerts(prev => !prev)}
            className="relative p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
            aria-label="Notifications"
          >
            <Bell className="w-5 h-5" />
            {alertCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full ring-2 ring-white" />
            )}
          </button>

          {/* Alerts Dropdown */}
          {showAlerts && (
            <div className="absolute right-0 top-12 w-80 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                <span className="text-sm font-semibold text-slate-900">Active Alerts</span>
                <button onClick={() => setShowAlerts(false)} className="text-slate-400 hover:text-slate-600">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-50">
                {alerts.length === 0 ? (
                  <div className="p-4 text-center text-sm text-slate-500">No active alerts</div>
                ) : (
                  alerts.slice(0, 8).map(alert => (
                    <div key={alert.alert_id} className="px-4 py-3 hover:bg-slate-50">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${getSeverityDot(alert.severity)}`} />
                        <span className="text-xs font-semibold text-slate-900 truncate">{alert.title}</span>
                      </div>
                      <p className="text-xs text-slate-500 ml-4 truncate">{alert.message}</p>
                    </div>
                  ))
                )}
              </div>
              <div className="border-t border-slate-100 px-4 py-2">
                <button
                  onClick={() => { router.push('/realtime'); setShowAlerts(false); }}
                  className="text-xs text-blue-600 hover:text-blue-700 font-medium"
                >
                  View all in Real-Time →
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="w-px h-6 bg-slate-200 mx-2 hidden sm:block" />

        {/* User Profile */}
        <div className="relative" ref={userMenuRef}>
          <button
            onClick={() => setShowUserMenu(prev => !prev)}
            className="flex items-center gap-3 hover:opacity-80 transition-opacity"
            aria-label="User menu"
          >
            <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-700">
              <User className="w-4 h-4" />
            </div>
            <div className="hidden sm:flex flex-col text-left">
              <span className="text-sm font-semibold text-slate-900 leading-none capitalize">{userName}</span>
              <span className="text-[11px] text-slate-500 mt-1 leading-none capitalize">{userRole}</span>
            </div>
          </button>

          {/* User Dropdown */}
          {showUserMenu && (
            <div className="absolute right-0 top-12 w-44 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden">
              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-2 px-4 py-3 text-sm text-red-600 hover:bg-red-50 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
