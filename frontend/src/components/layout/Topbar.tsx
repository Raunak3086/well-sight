'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Search, Bell, User } from 'lucide-react';
import { getActiveAlerts } from '@/lib/api';

export function Topbar() {
  const pathname = usePathname();
  const [alertCount, setAlertCount] = useState(0);

  useEffect(() => {
    const fetchAlerts = async () => {
      try {
        const alerts = await getActiveAlerts();
        setAlertCount(alerts.length);
      } catch (error) {
        console.error('Failed to fetch alerts:', error);
      }
    };
    
    fetchAlerts();
    const interval = setInterval(fetchAlerts, 30000);
    return () => clearInterval(interval);
  }, []);

  const formatPathname = (path: string) => {
    if (path === '/') return 'Dashboard';
    return path
      .split('/')
      .filter(Boolean)
      .map(part => part.charAt(0).toUpperCase() + part.slice(1).replace('-', ' '))
      .join(' / ');
  };

  return (
    <header className="h-16 bg-white/80 backdrop-blur-md border-b border-slate-200 sticky top-0 z-10 flex items-center justify-between px-6 shrink-0">
      {/* Left: Page Title/Breadcrumb */}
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
            className="w-full bg-slate-100 text-sm text-slate-900 rounded-lg pl-9 pr-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:bg-white transition-all"
          />
        </div>
      </div>

      {/* Right: Actions & User */}
      <div className="flex items-center gap-4">
        {/* Notifications */}
        <button className="relative p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors">
          <Bell className="w-5 h-5" />
          {alertCount > 0 && (
            <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full ring-2 ring-white"></span>
          )}
        </button>

        <div className="w-px h-6 bg-slate-200 mx-2 hidden sm:block"></div>

        {/* User Profile */}
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600">
            <User className="w-4 h-4" />
          </div>
          <div className="hidden sm:flex flex-col">
            <span className="text-sm font-semibold text-slate-900 leading-none">Drilling Engineer</span>
            <span className="text-[11px] text-slate-500 mt-1 leading-none">OIL India</span>
          </div>
        </div>
      </div>
    </header>
  );
}
