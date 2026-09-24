'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard, MapPin, Activity, Database,
  MessageSquare, FileText, Upload, ChevronLeft, ChevronRight, Crosshair, Users, BookOpen, X, Settings,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { isAdmin } from '@/lib/auth';
import { Tooltip } from '@/components/ui/Tooltip';

interface NavItem {
  name: string;
  href: string;
  icon: React.ElementType;
  badge?: string;
}

const OPERATIONS: NavItem[] = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { name: 'Nearby Wells', href: '/nearby-wells', icon: MapPin },
  { name: 'Correlation', href: '/correlation', icon: Activity },
  { name: 'Real-Time', href: '/realtime', icon: Database, badge: 'Live' },
];

const TOOLS: NavItem[] = [
  { name: 'Ask NWIS', href: '/chat', icon: MessageSquare, badge: 'RAG' },
  { name: 'Knowledge Base', href: '/knowledge', icon: BookOpen },
  { name: 'Reports', href: '/reports', icon: FileText },
  { name: 'Ingest Docs', href: '/ingest', icon: Upload },
];

const ADMIN_ITEMS: NavItem[] = [
  { name: 'Users & Access', href: '/users', icon: Users },
];

export function Sidebar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [userIsAdmin, setUserIsAdmin] = useState(false);

  useEffect(() => {
    setMounted(true);
    setUserIsAdmin(isAdmin());
    try {
      const stored = localStorage.getItem('nwis_sidebar_collapsed');
      if (stored) setCollapsed(stored === 'true');
    } catch {
      // Ignore
    }
    const toggleMobile = () => setMobileOpen((value) => !value);
    window.addEventListener('nwis:toggle-mobile-nav', toggleMobile);
    return () => window.removeEventListener('nwis:toggle-mobile-nav', toggleMobile);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem('nwis_sidebar_collapsed', String(next));
    } catch {
      // Ignore
    }
  };

  if (!mounted) {
    return <div className="nav-shell hidden h-screen w-[252px] flex-shrink-0 border-r md:flex" />;
  }

  const NavLink = ({ item }: { item: NavItem }) => {
    const isActive =
      pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href));

    const content = (
      <Link
        href={item.href}
        prefetch
        onClick={() => setMobileOpen(false)}
        aria-current={isActive ? 'page' : undefined}
        className={cn(
          'group relative flex items-center gap-3 px-3 h-[40px] rounded-[9px] font-medium text-[13px] transition-[background-color,color] duration-150 select-none',
          isActive
            ? 'nav-link-active'
            : 'nav-link',
          collapsed && 'justify-center px-0 w-11 mx-auto'
        )}
      >
        <item.icon
          className={cn(
            'w-[17px] h-[17px] shrink-0 transition-colors',
            isActive ? 'text-[var(--nav-primary)]' : 'text-[var(--nav-muted)] group-hover:text-[var(--nav-foreground)]'
          )}
        />

        {!collapsed && (
          <span className="flex-1 truncate leading-none tracking-[-0.01em]">{item.name}</span>
        )}

        {!collapsed && item.badge && (
          <span
            className={cn(
              'px-1.5 py-0.5 rounded-md text-[9px] font-mono font-semibold tracking-wide shrink-0',
              isActive
                ? 'bg-primary text-white'
                : 'bg-[var(--nav-badge-bg)] text-[var(--nav-badge-text)] border border-[var(--nav-badge-border)] group-hover:border-[var(--nav-primary)]/30'
            )}
          >
            {item.badge}
          </span>
        )}

      </Link>
    );

    if (collapsed) {
      return (
        <Tooltip content={item.name} position="right">
          {content}
        </Tooltip>
      );
    }

    return content;
  };

  return (
    <>
      {mobileOpen && (
        <div
          role="button"
          tabIndex={0}
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-xs md:hidden animate-fade-in"
          onClick={() => setMobileOpen(false)}
          onKeyDown={(e) => e.key === 'Escape' && setMobileOpen(false)}
        />
      )}

      <aside
        className={cn(
          'nav-shell h-screen flex flex-col backdrop-blur-xl border-r shrink-0 select-none z-40 transition-[width,background-color,border-color] duration-200 ease-out',
          collapsed ? 'w-[72px]' : 'w-[252px]',
          mobileOpen
            ? 'fixed inset-y-0 left-0 z-50 flex w-[270px] shadow-elevated md:relative md:z-auto md:shadow-none'
            : 'hidden md:flex'
        )}
      >
        {/* Workspace Brand Header */}
        <div className="h-[72px] flex items-center justify-between px-4 border-b border-default shrink-0">
          <Link href="/dashboard" prefetch className="flex items-center gap-3 min-w-0">
            <div className="nav-brand-mark relative w-[38px] h-[38px] rounded-[11px] bg-primary text-white flex items-center justify-center shrink-0">
              <Crosshair className="w-[19px] h-[19px]" strokeWidth={1.8} />
            </div>

            {!collapsed && (
              <div className="flex flex-col whitespace-nowrap overflow-hidden gap-0.5">
                <div className="flex items-center gap-1.5">
                  <span className="nav-brand-title font-display font-semibold text-[17px] text-[var(--nav-foreground)] leading-tight tracking-[-0.035em]">NWIS</span>
                  <span className="nav-brand-chip text-[9px] font-semibold px-1.5 py-0.5 rounded-md uppercase tracking-[0.08em]">eRTMAC</span>
                </div>
                <span className="nav-brand-subtitle text-[10px] text-[var(--nav-muted)] font-medium tracking-[0.025em]">Nearby-well intelligence</span>
              </div>
            )}
          </Link>

          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-2 nav-muted hover:bg-[var(--nav-surface)] hover:text-[var(--nav-foreground)] md:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Sections */}
        <div className="flex-1 overflow-y-auto py-5 px-3 flex flex-col gap-6">
          {/* Operations Section */}
          <div className="flex flex-col gap-1">
            {!collapsed && (
              <div className="px-3 mb-2 text-[10px] font-semibold nav-muted uppercase tracking-[0.11em]">
                Operations
              </div>
            )}
            <nav className="flex flex-col gap-1" aria-label="Operations Navigation">
              {OPERATIONS.map((item) => (
                <NavLink key={item.name} item={item} />
              ))}
            </nav>
          </div>

          {/* Tools & AI Section */}
          <div className="flex flex-col gap-1">
            {!collapsed && (
              <div className="px-3 mb-2 text-[10px] font-semibold nav-muted uppercase tracking-[0.11em]">
                Intelligence &amp; tools
              </div>
            )}
            <nav className="flex flex-col gap-1" aria-label="Tools Navigation">
              {TOOLS.map((item) => (
                <NavLink key={item.name} item={item} />
              ))}
            </nav>
          </div>

          {/* Admin Section */}
          {userIsAdmin && (
            <div className="flex flex-col gap-1">
              {!collapsed && (
                <div className="px-3 mb-2 text-[10px] font-semibold nav-muted uppercase tracking-[0.11em]">
                  Administration
                </div>
              )}
              <nav className="flex flex-col gap-1" aria-label="Administration Navigation">
                {ADMIN_ITEMS.map((item) => (
                  <NavLink key={item.name} item={item} />
                ))}
              </nav>
            </div>
          )}
        </div>

        {/* User Profile Mini Bar (Toolbox.ai style) */}
        {!collapsed ? (
          <div className="nav-profile mx-3 mb-2 p-2 rounded-xl flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/images/user/owner.png"
                alt="User"
                className="w-8 h-8 rounded-full object-cover border border-[var(--nav-primary)]/40 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--nav-foreground)] truncate leading-tight">Drilling Engineer</p>
                <p className="nav-profile-role text-[10px] leading-tight mt-0.5">Assam Basin</p>
              </div>
            </div>
            <Link
              href="/users"
              className="p-1.5 rounded-lg text-[var(--nav-muted)] hover:text-[var(--nav-foreground)] hover:bg-[var(--nav-surface)] transition-colors"
              title="Settings & Access"
            >
              <Settings className="w-3.5 h-3.5" />
            </Link>
          </div>
        ) : (
          <div className="mx-auto mb-2 flex justify-center">
            <img
              src="/images/user/owner.png"
              alt="User"
              className="w-8 h-8 rounded-full object-cover border border-[var(--nav-primary)]/40"
            />
          </div>
        )}

        {/* Sidebar Footer with Collapse Toggle & Status */}
        <div className="nav-footer p-3 border-t border-[var(--nav-border)] shrink-0 flex items-center justify-between gap-2">
          {!collapsed && (
            <div className="text-[10px] nav-muted px-1.5 tracking-[0.02em]">
              eRTMAC workspace
            </div>
          )}

          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={cn(
              'p-2 rounded-xl nav-muted hover:text-[var(--nav-foreground)] hover:bg-[var(--nav-surface)] transition-colors',
              collapsed && 'w-full flex justify-center'
            )}
            title={collapsed ? 'Expand (Ctrl B)' : 'Collapse'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>
      </aside>
    </>
  );
}
