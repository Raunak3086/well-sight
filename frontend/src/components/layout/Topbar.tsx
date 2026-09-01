'use client';

import { Bell, Search, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getActiveAlerts } from '@/lib/api';

export default function Topbar() {
  const [alertCount, setAlertCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const fetchAlerts = async () => {
      try {
        const alerts = await getActiveAlerts();
        setAlertCount(alerts.length);
      } catch { /* silent */ }
    };
    fetchAlerts();
    const interval = setInterval(fetchAlerts, 10000);
    return () => clearInterval(interval);
  }, []);

  return (
    <header className="h-14 bg-navy-950/80 backdrop-blur-md border-b border-navy-800/60
                        flex items-center justify-between px-6 sticky top-0 z-30">
      {/* Search */}
      <div className="flex items-center gap-2 bg-navy-900/60 border border-navy-700/50
                      rounded-lg px-3 py-1.5 w-80">
        <Search size={14} className="text-gray-500" />
        <input
          type="text"
          placeholder="Search wells, formations, events..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="bg-transparent text-sm text-gray-200 placeholder-gray-500
                     focus:outline-none w-full"
        />
      </div>

      <div className="flex items-center gap-4">
        {/* Alert Bell */}
        <button className="relative p-2 rounded-lg hover:bg-navy-800 transition-colors">
          <Bell size={18} className="text-gray-400" />
          {alertCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-red-500 text-white
                           text-[10px] font-bold rounded-full flex items-center justify-center">
              {alertCount}
            </span>
          )}
        </button>

        {/* User */}
        <div className="flex items-center gap-2 pl-3 border-l border-navy-700/50">
          <div className="w-7 h-7 bg-drill-cyan/20 rounded-full flex items-center justify-center">
            <User size={14} className="text-drill-cyan" />
          </div>
          <div className="hidden md:block">
            <p className="text-xs font-medium text-gray-200">Drilling Eng.</p>
            <p className="text-[10px] text-gray-500">OIL India</p>
          </div>
        </div>
      </div>
    </header>
  );
}
