'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard, MapPin, Activity, Database,
  MessageSquare, FileText, Upload, ChevronLeft, ChevronRight, Crosshair, Users, BookOpen, X,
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
    return <div className="nav-shell hidden h-screen w-[276px] flex-shrink-0 border-r md:flex" />;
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
          'group relative flex items-center gap-3 px-3 h-[42px] rounded-xl font-semibold text-xs sm:text-sm transition-[background-color,color,box-shadow] duration-150 select-none',
          isActive
            ? 'nav-link-active'
            : 'nav-link',
          collapsed && 'justify-center px-0 w-11 mx-auto'
        )}
      >
        <item.icon
          className={cn(
            'w-[17px] h-[17px] shrink-0 transition-colors',
            isActive ? 'text-[var(--nav-primary)]' : 'text-[var(--nav-muted)] group-hover:text-white'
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
                : 'bg-white/5 text-[var(--nav-muted)] border border-white/10 group-hover:border-white/20'
            )}
          >
            {item.badge}
          </span>
        )}

        {/* Active border bar indicator */}
        {isActive && !collapsed && (
          <span className="absolute left-0 top-2.5 bottom-2.5 w-[3px] bg-[var(--nav-primary)] rounded-r-full" />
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
          collapsed ? 'w-[78px]' : 'w-[276px]',
          mobileOpen
            ? 'fixed inset-y-0 left-0 z-50 flex w-[286px] shadow-elevated md:relative md:z-auto md:shadow-none'
            : 'hidden md:flex'
        )}
      >
        {/* Workspace Brand Header */}
        <div className="h-[76px] flex items-center justify-between px-4 border-b border-default shrink-0">
          <Link href="/dashboard" prefetch className="flex items-center gap-3 min-w-0">
            <div className="relative w-10 h-10 rounded-[14px] bg-gradient-to-br from-[#4968ff] via-[#7067f5] to-[#28c8b2] text-white flex items-center justify-center shrink-0 shadow-lg shadow-black/25 ring-1 ring-white/20">
              <Crosshair className="w-[19px] h-[19px] stroke-[2.1]" />
              <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#5ee7cf] ring-2 ring-[var(--nav-background)]" />
            </div>

            {!collapsed && (
              <div className="flex flex-col whitespace-nowrap overflow-hidden gap-0.5">
                <span className="font-display font-extrabold text-[15px] text-[var(--nav-foreground)] leading-tight tracking-[-0.03em]">NWIS</span>
                <span className="text-[10px] text-[var(--nav-muted)] font-semibold tracking-[0.08em] uppercase">eRTMAC intelligence</span>
              </div>
            )}
          </Link>

          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-2 nav-muted hover:bg-white/10 hover:text-white md:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Sections */}
        <div className="flex-1 overflow-y-auto py-6 px-3 flex flex-col gap-7">
          {/* Operations Section */}
          <div className="flex flex-col gap-1">
            {!collapsed && (
              <div className="px-3 mb-2 flex items-center gap-2 text-[10px] font-semibold nav-muted uppercase tracking-[0.13em] font-mono">
                <span className="h-px w-3 bg-[#8298ff]" /> Operations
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
              <div className="px-3 mb-2 flex items-center gap-2 text-[10px] font-semibold nav-muted uppercase tracking-[0.13em] font-mono">
                <span className="h-px w-3 bg-[#43d6c0]" /> Intelligence & Tools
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
                <div className="px-3 mb-2 flex items-center gap-2 text-[10px] font-semibold nav-muted uppercase tracking-[0.13em] font-mono">
                  <span className="h-px w-3 bg-[#ffd166]" /> Administration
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

        {/* Sidebar Footer with Collapse Toggle & Status */}
        <div className="p-3 border-t border-[var(--nav-border)] shrink-0 flex items-center justify-between gap-2 bg-white/[0.03]">
          {!collapsed && (
            <div className="flex items-center gap-2 text-[10px] nav-muted px-1.5 font-mono">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-40" /><span className="relative inline-flex h-2 w-2 rounded-full bg-accent" /></span>
              <span className="tracking-wide">STREAM ONLINE</span>
            </div>
          )}

          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={cn(
              'p-2 rounded-xl nav-muted hover:text-white hover:bg-white/10 transition-colors',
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
