'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, MapPin, Database, MessageSquare, Menu } from 'lucide-react';
import { cn } from '@/lib/utils';

export function MobileNavigation() {
  const pathname = usePathname();

  const toggleSidebar = () => {
    window.dispatchEvent(new Event('nwis:toggle-mobile-nav'));
  };

  const navItems = [
    { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { name: 'Wells', href: '/nearby-wells', icon: MapPin },
    { name: 'Real-Time', href: '/realtime', icon: Database },
    { name: 'Ask AI', href: '/chat', icon: MessageSquare },
  ];

  return (
    <nav
      aria-label="Mobile Navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-surface/90 backdrop-blur-xl border-t border-default py-2 px-3 flex items-center justify-around shadow-elevated select-none"
    >
      {navItems.map((item) => {
        const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href));

        return (
          <Link
            key={item.name}
            href={item.href}
            className={cn(
              'flex flex-col items-center gap-1 py-1.5 px-3 rounded-xl transition-[background-color,color,transform] duration-150',
              isActive
                ? 'text-primary font-semibold bg-primary/10'
                : 'text-muted hover:text-heading active:scale-95'
            )}
          >
            <item.icon className={cn('w-5 h-5', isActive ? 'text-primary' : 'text-muted')} />
            <span className="text-[10px] leading-none">{item.name}</span>
          </Link>
        );
      })}

      <button
        type="button"
        onClick={toggleSidebar}
        className="flex flex-col items-center gap-1 py-1 px-3 rounded-xl text-muted hover:text-heading active:scale-95 transition-all"
        aria-label="Open full menu"
      >
        <Menu className="w-5 h-5" />
        <span className="text-[10px] leading-none">More</span>
      </button>
    </nav>
  );
}
