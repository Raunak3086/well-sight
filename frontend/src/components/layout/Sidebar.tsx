'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { 
  LayoutDashboard, MapPin, Activity, Database, 
  MessageSquare, FileText, Upload, ChevronLeft, ChevronRight, Crosshair, Users, BookOpen
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { isAdmin } from '@/lib/auth';

interface NavItem {
  name: string;
  href: string;
  icon: React.ElementType;
}

const OPERATIONS: NavItem[] = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { name: 'Nearby Wells', href: '/nearby-wells', icon: MapPin },
  { name: 'Correlation', href: '/correlation', icon: Activity },
  { name: 'Real-Time', href: '/realtime', icon: Database },
];

const TOOLS: NavItem[] = [
  { name: 'Ask NWIS', href: '/chat', icon: MessageSquare },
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
  const [mounted, setMounted] = useState(false);
  const [userIsAdmin, setUserIsAdmin] = useState(false);

  useEffect(() => {
    setMounted(true);
    setUserIsAdmin(isAdmin());
    const stored = localStorage.getItem('nwis_sidebar_collapsed');
    if (stored) setCollapsed(stored === 'true');
  }, []);

  const toggleCollapsed = () => {
    setCollapsed(!collapsed);
    localStorage.setItem('nwis_sidebar_collapsed', String(!collapsed));
  };

  if (!mounted) return <div className="w-60 h-screen bg-white border-r border-slate-200 flex-shrink-0" />;

  const NavLink = ({ item }: { item: NavItem }) => {
    const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href));
    return (
      <Link
        href={item.href}
        title={collapsed ? item.name : undefined}
        className={cn(
          "flex items-center gap-3 px-3 py-2.5 rounded-r-lg transition-colors border-l-[3px]",
          isActive 
            ? "bg-blue-50 text-blue-600 border-blue-600" 
            : "text-slate-500 border-transparent hover:bg-slate-50 hover:text-slate-900",
          collapsed && "justify-center px-0 w-12 mx-auto rounded-lg border-l-0"
        )}
      >
        <item.icon className={cn("w-5 h-5", isActive ? "text-blue-600" : "text-slate-500")} />
        {!collapsed && <span className="font-medium text-sm">{item.name}</span>}
      </Link>
    );
  };

  return (
    <aside
      className={cn(
        "h-screen flex flex-col bg-white border-r border-slate-200 transition-all duration-300 flex-shrink-0",
        collapsed ? "w-16" : "w-60"
      )}
    >
      {/* Logo Area */}
      <div className="h-16 flex items-center justify-center px-4 border-b border-slate-200 shrink-0">
        <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
          <Crosshair className="w-4 h-4" />
        </div>
        {!collapsed && (
          <div className="ml-3 flex flex-col whitespace-nowrap overflow-hidden">
            <span className="font-bold text-slate-900 leading-tight">NWIS</span>
            <span className="text-[10px] text-slate-500 font-medium">eRTMAC Platform</span>
          </div>
        )}
      </div>

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto py-6 flex flex-col gap-8">
        <div>
          {!collapsed && (
            <div className="px-4 mb-2 text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Operations
            </div>
          )}
          <nav className="flex flex-col gap-1 pr-4">
            {OPERATIONS.map((item) => (
              <NavLink key={item.name} item={item} />
            ))}
          </nav>
        </div>

        <div>
          {!collapsed && (
            <div className="px-4 mb-2 text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Tools
            </div>
          )}
          <nav className="flex flex-col gap-1 pr-4">
            {TOOLS.map((item) => (
              <NavLink key={item.name} item={item} />
            ))}
          </nav>
        </div>

        {userIsAdmin && (
          <div>
            {!collapsed && (
              <div className="px-4 mb-2 text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Administration
              </div>
            )}
            <nav className="flex flex-col gap-1 pr-4">
              {ADMIN_ITEMS.map((item) => (
                <NavLink key={item.name} item={item} />
              ))}
            </nav>
          </div>
        )}
      </div>

      {/* Toggle Button */}
      <div className="p-4 border-t border-slate-200 flex justify-end shrink-0">
        <button
          onClick={toggleCollapsed}
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors w-full flex justify-center"
        >
          {collapsed ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5 ml-auto" />}
        </button>
      </div>
    </aside>
  );
}
