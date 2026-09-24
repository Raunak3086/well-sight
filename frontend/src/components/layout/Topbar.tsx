'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  Search,
  Bell,
  LogOut,
  X,
  Menu,
  Sun,
  Moon,
  Laptop,
  Check,
  Activity,
  Layers,
  ShieldCheck,
  ExternalLink,
} from 'lucide-react';
import { getActiveAlerts, dismissAlert } from '@/lib/api';
import { decodeToken, removeToken } from '@/lib/auth';
import { useTheme, Theme } from '@/lib/theme';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { useToast } from '@/components/ui/Toast';
import type { Alert } from '@/lib/types';
import { cn } from '@/lib/utils';

export function Topbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { toast } = useToast();

  const [alertCount, setAlertCount] = useState(0);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [showAlerts, setShowAlerts] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showThemeMenu, setShowThemeMenu] = useState(false);
  const [userName, setUserName] = useState('Drilling Engineer');
  const [userRole, setUserRole] = useState('OIL India');

  const alertsRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const themeMenuRef = useRef<HTMLDivElement>(null);

  // Fetch user info from JWT
  useEffect(() => {
    try {
      const payload = decodeToken();
      if (payload) {
        if (payload.sub) setUserName(payload.sub);
        if (payload.role) setUserRole(payload.role);
      }
    } catch {
      // Ignore JWT errors
    }
  }, []);

  const fetchAlerts = useCallback(async () => {
    try {
      const activeAlerts = await getActiveAlerts();
      setAlerts(activeAlerts || []);
      setAlertCount((activeAlerts || []).length);
    } catch {
      // Silent fail
    }
  }, []);

  useEffect(() => {
    fetchAlerts();
    const interval = setInterval(fetchAlerts, 25000);
    return () => clearInterval(interval);
  }, [fetchAlerts]);

  // Dismiss alert handler
  const handleDismissAlert = async (e: React.MouseEvent, alertId: string) => {
    e.stopPropagation();
    try {
      await dismissAlert(alertId);
      setAlerts((prev) => prev.filter((a) => a.alert_id !== alertId));
      setAlertCount((prev) => Math.max(0, prev - 1));
      toast.info('Alert dismissed', `Alert #${alertId} cleared from active queue.`);
    } catch (err) {
      console.error('Error dismissing alert', err);
    }
  };

  // Close dropdowns on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (alertsRef.current && !alertsRef.current.contains(e.target as Node)) {
        setShowAlerts(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setShowUserMenu(false);
      }
      if (themeMenuRef.current && !themeMenuRef.current.contains(e.target as Node)) {
        setShowThemeMenu(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleLogout = () => {
    removeToken();
    toast.info('Signed out', 'You have been safely logged out.');
    router.replace('/login');
  };

  const openCommandPalette = () => {
    window.dispatchEvent(new Event('nwis:open-command-palette'));
  };

  const toggleMobileNav = () => {
    window.dispatchEvent(new Event('nwis:toggle-mobile-nav'));
  };

  const formatPathname = (path: string) => {
    if (path === '/' || path === '/dashboard') return 'Operations Dashboard';
    const parts = path.split('/').filter(Boolean);
    return parts
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1).replace(/-/g, ' '))
      .join(' / ');
  };

  const getSeverityBadge = (severity: string) => {
    switch (severity?.toLowerCase()) {
      case 'critical':
        return <Badge variant="critical" size="sm" dot>Critical</Badge>;
      case 'high':
        return <Badge variant="high" size="sm" dot>High</Badge>;
      case 'medium':
        return <Badge variant="medium" size="sm" dot>Warning</Badge>;
      default:
        return <Badge variant="info" size="sm" dot>Notice</Badge>;
    }
  };

  return (
    <header className="h-[72px] bg-surface/75 backdrop-blur-xl border-b border-default sticky top-0 z-30 flex items-center justify-between px-4 sm:px-7 shrink-0 transition-[background-color,border-color] duration-150">
      {/* Left: Mobile Toggle & Breadcrumbs */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          aria-label="Open mobile navigation"
          onClick={toggleMobileNav}
          className="rounded-lg p-2 text-muted hover:bg-surface-subtle hover:text-heading md:hidden transition-colors"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-muted truncate">
          <span className="hidden sm:inline font-mono text-[11px] text-muted/70">eRTMAC</span>
          <span className="hidden sm:inline text-default">/</span>
          <span className="font-display font-extrabold text-heading truncate tracking-[-0.02em]">{formatPathname(pathname)}</span>
        </div>
      </div>

      {/* Center: Command Palette Trigger */}
      <div className="flex-1 max-w-sm mx-4 hidden lg:block">
        <button
          type="button"
          onClick={openCommandPalette}
          className="w-full flex items-center justify-between px-3.5 py-2.5 bg-surface-subtle/80 hover:bg-surface-hover border border-default rounded-xl text-xs text-muted transition-[background-color,border-color,box-shadow] duration-150 group shadow-xs"
        >
          <div className="flex items-center gap-2.5">
            <Search className="w-3.5 h-3.5 text-muted group-hover:text-heading transition-colors" />
            <span className="group-hover:text-heading transition-colors">Search or jump to...</span>
          </div>
          <kbd className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-mono text-muted bg-surface border border-default rounded-md shadow-2xs">
            <span>Ctrl</span>
            <span>K</span>
          </kbd>
        </button>
      </div>

      {/* Right: Status, Theme, Notifications, User */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Real-time Connectivity Badge */}
        <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          <span>OIL Stream Live</span>
        </div>

        {/* Theme Switcher Dropdown */}
        <div className="relative" ref={themeMenuRef}>
          <button
            type="button"
            onClick={() => setShowThemeMenu((prev) => !prev)}
            aria-label="Toggle theme appearance"
            aria-expanded={showThemeMenu}
            className="p-2 rounded-lg text-muted hover:text-heading hover:bg-surface-subtle transition-colors"
          >
            {resolvedTheme === 'dark' ? (
              <Moon className="w-4 h-4 text-amber-400" />
            ) : (
              <Sun className="w-4 h-4 text-amber-600" />
            )}
          </button>

          {showThemeMenu && (
            <div className="absolute right-0 top-12 w-36 bg-surface border border-default rounded-xl shadow-elevated z-50 p-1 divide-y divide-default/40 animate-scale-in">
              <button
                type="button"
                onClick={() => {
                  setTheme('light');
                  setShowThemeMenu(false);
                }}
                className={cn(
                  'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors text-left',
                  theme === 'light'
                    ? 'text-primary bg-primary/10'
                    : 'text-heading hover:bg-surface-subtle'
                )}
              >
                <div className="flex items-center gap-2">
                  <Sun className="w-3.5 h-3.5 text-amber-500" />
                  <span>Light</span>
                </div>
                {theme === 'light' && <Check className="w-3 h-3 text-primary" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  setTheme('dark');
                  setShowThemeMenu(false);
                }}
                className={cn(
                  'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors text-left',
                  theme === 'dark'
                    ? 'text-primary bg-primary/10'
                    : 'text-heading hover:bg-surface-subtle'
                )}
              >
                <div className="flex items-center gap-2">
                  <Moon className="w-3.5 h-3.5 text-amber-400" />
                  <span>Dark</span>
                </div>
                {theme === 'dark' && <Check className="w-3 h-3 text-primary" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  setTheme('system');
                  setShowThemeMenu(false);
                }}
                className={cn(
                  'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors text-left',
                  theme === 'system'
                    ? 'text-primary bg-primary/10'
                    : 'text-heading hover:bg-surface-subtle'
                )}
              >
                <div className="flex items-center gap-2">
                  <Laptop className="w-3.5 h-3.5 text-muted" />
                  <span>System</span>
                </div>
                {theme === 'system' && <Check className="w-3 h-3 text-primary" />}
              </button>
            </div>
          )}
        </div>

        {/* Notifications Dropdown */}
        <div className="relative" ref={alertsRef}>
          <button
            type="button"
            onClick={() => setShowAlerts((prev) => !prev)}
            className="relative p-2 text-muted hover:text-heading hover:bg-surface-subtle rounded-lg transition-colors"
            aria-label={`Active alerts: ${alertCount}`}
            aria-expanded={showAlerts}
          >
            <Bell className="w-4 h-4" />
            {alertCount > 0 && (
              <span className="absolute top-1.5 right-1.5 flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500 ring-2 ring-surface" />
              </span>
            )}
          </button>

          {showAlerts && (
            <div className="absolute right-0 top-12 w-80 sm:w-96 bg-surface border border-default rounded-2xl shadow-elevated z-50 overflow-hidden animate-scale-in">
              <div className="flex items-center justify-between px-4 py-3 border-b border-default bg-surface-subtle/50">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-heading">Active Alerts</span>
                  <Badge variant={alertCount > 0 ? 'critical' : 'default'} size="sm">
                    {alertCount}
                  </Badge>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAlerts(false)}
                  className="text-muted hover:text-heading p-1 rounded-md"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-default/50">
                {alerts.length === 0 ? (
                  <div className="p-6 text-center text-xs text-muted flex flex-col items-center gap-1.5">
                    <ShieldCheck className="w-6 h-6 text-emerald-500 mb-1" />
                    <p className="font-semibold text-heading">All Clear</p>
                    <p>No active anomalies or drilling alerts detected.</p>
                  </div>
                ) : (
                  alerts.slice(0, 8).map((alert) => (
                    <div
                      key={alert.alert_id}
                      className="p-3.5 hover:bg-surface-subtle/60 transition-colors flex items-start justify-between gap-3 group"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          {getSeverityBadge(alert.severity)}
                          <span className="text-xs font-semibold text-heading truncate">
                            {alert.title}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted line-clamp-2 leading-relaxed">
                          {alert.message}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => handleDismissAlert(e, alert.alert_id)}
                        className="opacity-0 group-hover:opacity-100 p-1 text-muted hover:text-heading hover:bg-surface-subtle rounded transition-opacity"
                        title="Dismiss alert"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="border-t border-default px-4 py-2.5 bg-surface-subtle/30 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    router.push('/realtime');
                    setShowAlerts(false);
                  }}
                  className="text-xs text-primary hover:underline font-medium inline-flex items-center gap-1"
                >
                  <span>Open live simulator</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
                <span className="text-[10px] text-muted font-mono">Assam Basin Context</span>
              </div>
            </div>
          )}
        </div>

        <div className="w-px h-5 bg-default mx-1 hidden sm:block" />

        {/* User Profile Menu */}
        <div className="relative" ref={userMenuRef}>
          <button
            type="button"
            onClick={() => setShowUserMenu((prev) => !prev)}
            className="flex items-center gap-2.5 p-1 rounded-xl hover:bg-surface-subtle transition-colors group"
            aria-label="User profile menu"
            aria-expanded={showUserMenu}
          >
            <Avatar
              src={userRole === 'admin' ? '/images/user/owner.png' : '/images/user/user-01.jpg'}
              name={userName}
              size="sm"
              status="online"
            />
            <div className="hidden sm:flex flex-col text-left">
              <span className="text-xs font-semibold text-heading leading-tight capitalize truncate max-w-[120px] group-hover:text-primary transition-colors">
                {userName}
              </span>
              <span className="text-[10px] text-muted leading-tight capitalize">
                {userRole}
              </span>
            </div>
          </button>

          {showUserMenu && (
            <div className="absolute right-0 top-12 w-52 bg-surface border border-default rounded-2xl shadow-elevated z-50 p-1.5 divide-y divide-default/50 animate-scale-in">
              <div className="px-3 py-2.5 text-left flex items-center gap-3">
                <Avatar
                  src={userRole === 'admin' ? '/images/user/owner.png' : '/images/user/user-01.jpg'}
                  name={userName}
                  size="md"
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-heading capitalize truncate">{userName}</p>
                  <p className="text-[11px] text-muted font-mono mt-0.5 capitalize">{userRole} access</p>
                </div>
              </div>

              <div className="py-1">
                <button
                  type="button"
                  onClick={() => {
                    router.push('/dashboard');
                    setShowUserMenu(false);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs text-heading hover:bg-surface-subtle transition-colors"
                >
                  <Activity className="w-3.5 h-3.5 text-muted" />
                  <span>Operations Dashboard</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    router.push('/realtime');
                    setShowUserMenu(false);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs text-heading hover:bg-surface-subtle transition-colors"
                >
                  <Layers className="w-3.5 h-3.5 text-muted" />
                  <span>Live Simulator Stream</span>
                </button>
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
