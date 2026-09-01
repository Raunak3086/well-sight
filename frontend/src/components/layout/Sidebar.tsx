'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard, Map, Activity, MessageSquare,
  Upload, FileText, Database, ChevronLeft, ChevronRight,
} from 'lucide-react';
import { useState } from 'react';

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/map', label: 'Map View', icon: Map },
  { href: '/realtime', label: 'Real-Time', icon: Activity },
  { href: '/correlation', label: 'Correlation', icon: Database },
  { href: '/chat', label: 'Ask NWIS', icon: MessageSquare },
  { href: '/ingest', label: 'Ingest Docs', icon: Upload },
  { href: '/reports', label: 'Reports', icon: FileText },
];

export default function Sidebar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside
      className={`${
        collapsed ? 'w-16' : 'w-56'
      } h-screen sticky top-0 bg-navy-950 border-r border-navy-800/60
        flex flex-col transition-all duration-200 z-40`}
    >
      {/* Logo */}
      <div className="flex items-center gap-2 px-4 py-4 border-b border-navy-800/60">
        <div className="w-8 h-8 rounded-lg bg-drill-cyan/20 flex items-center justify-center shrink-0">
          <span className="text-drill-cyan font-bold text-sm">N</span>
        </div>
        {!collapsed && (
          <div className="overflow-hidden">
            <h1 className="text-sm font-bold text-white leading-tight">NWIS</h1>
            <p className="text-[10px] text-gray-500 leading-tight">eRTMAC Platform</p>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-3 px-2 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={active ? 'nav-link-active' : 'nav-link'}
              title={collapsed ? label : undefined}
            >
              <Icon size={18} className="shrink-0" />
              {!collapsed && <span>{label}</span>}
            </Link>
          );
        })}
      </nav>

      {/* Collapse Toggle */}
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="p-3 border-t border-navy-800/60 text-gray-500 hover:text-white
                   transition-colors flex items-center justify-center"
      >
        {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
      </button>
    </aside>
  );
}
