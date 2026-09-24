'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  LayoutDashboard,
  MapPin,
  Activity,
  Database,
  MessageSquare,
  BookOpen,
  FileText,
  Upload,
  Users,
  Sun,
  Moon,
  Play,
  LogOut,
  Crosshair,
  ArrowRight,
  CornerDownLeft,
} from 'lucide-react';
import { useTheme } from '@/lib/theme';
import { removeToken } from '@/lib/auth';
import { cn } from '@/lib/utils';

interface CommandItem {
  id: string;
  title: string;
  category: 'Navigation' | 'Actions' | 'Wells';
  icon: React.ReactNode;
  keywords?: string[];
  shortcut?: string;
  perform: () => void;
}

export function CommandPalette() {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const router = useRouter();
  const { resolvedTheme, toggleTheme } = useTheme();
  const inputRef = useRef<HTMLInputElement>(null);

  // Global keydown listener for Cmd+K / Ctrl+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      } else if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };

    const handleCustomTrigger = () => {
      setIsOpen(true);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('nwis:open-command-palette', handleCustomTrigger);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('nwis:open-command-palette', handleCustomTrigger);
    };
  }, [isOpen]);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  const commands: CommandItem[] = useMemo(
    () => [
      // Navigation
      {
        id: 'nav-dashboard',
        title: 'Dashboard Overview',
        category: 'Navigation',
        icon: <LayoutDashboard className="w-4 h-4 text-blue-500" />,
        keywords: ['kpi', 'alerts', 'corridor', 'home', 'main'],
        perform: () => router.push('/dashboard'),
      },
      {
        id: 'nav-wells',
        title: 'Nearby Wells & Spatial Map',
        category: 'Navigation',
        icon: <MapPin className="w-4 h-4 text-emerald-500" />,
        keywords: ['map', 'gis', 'offset', 'radius', 'search', 'similarity'],
        perform: () => router.push('/nearby-wells'),
      },
      {
        id: 'nav-correlation',
        title: 'Well Stratigraphic Correlation',
        category: 'Navigation',
        icon: <Activity className="w-4 h-4 text-purple-500" />,
        keywords: ['formations', 'cross-section', 'lithology', 'mechanics'],
        perform: () => router.push('/correlation'),
      },
      {
        id: 'nav-realtime',
        title: 'Live Real-Time Simulator & Telemetry',
        category: 'Navigation',
        icon: <Database className="w-4 h-4 text-cyan-500" />,
        keywords: ['rop', 'wob', 'rpm', 'sensor', 'simulator', 'replay', 'kick', 'stuck pipe'],
        perform: () => router.push('/realtime'),
      },
      {
        id: 'nav-chat',
        title: 'Domain Intelligence & GraphRAG',
        category: 'Navigation',
        icon: <MessageSquare className="w-4 h-4 text-blue-600" />,
        keywords: ['ai', 'chat', 'graphrag', 'assistant', 'faiss', 'query'],
        perform: () => router.push('/chat'),
      },
      {
        id: 'nav-knowledge',
        title: 'Knowledge Base & Event Lessons',
        category: 'Navigation',
        icon: <BookOpen className="w-4 h-4 text-amber-500" />,
        keywords: ['browse', 'lessons', 'incidents', 'mitigations', 'drilling events'],
        perform: () => router.push('/knowledge'),
      },
      {
        id: 'nav-reports',
        title: 'Pre-Drill Risk Report Generator',
        category: 'Navigation',
        icon: <FileText className="w-4 h-4 text-rose-500" />,
        keywords: ['pdf', 'hazard', 'export', 'download', 'brief'],
        perform: () => router.push('/reports'),
      },
      {
        id: 'nav-ingest',
        title: 'Ingest Engineering Documents',
        category: 'Navigation',
        icon: <Upload className="w-4 h-4 text-indigo-500" />,
        keywords: ['upload', 'parse', 'pipeline', 'pdf', 'docx', 'las'],
        perform: () => router.push('/ingest'),
      },
      {
        id: 'nav-users',
        title: 'User & Access Security (Admin)',
        category: 'Navigation',
        icon: <Users className="w-4 h-4 text-slate-500" />,
        keywords: ['admin', 'roles', 'password', 'accounts', 'rbac'],
        perform: () => router.push('/users'),
      },

      // Actions
      {
        id: 'act-theme',
        title: resolvedTheme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        category: 'Actions',
        icon:
          resolvedTheme === 'dark' ? (
            <Sun className="w-4 h-4 text-amber-400" />
          ) : (
            <Moon className="w-4 h-4 text-slate-600" />
          ),
        shortcut: 'T',
        keywords: ['theme', 'dark', 'light', 'color', 'appearance'],
        perform: () => toggleTheme(),
      },
      {
        id: 'act-sim',
        title: 'Launch Drilling Simulator (WL-442)',
        category: 'Actions',
        icon: <Play className="w-4 h-4 text-emerald-500" />,
        keywords: ['run', 'simulate', 'stream'],
        perform: () => router.push('/realtime'),
      },
      {
        id: 'act-logout',
        title: 'Sign Out of eRTMAC-NWIS',
        category: 'Actions',
        icon: <LogOut className="w-4 h-4 text-rose-500" />,
        keywords: ['exit', 'logout', 'signout'],
        perform: () => {
          removeToken();
          router.replace('/login');
        },
      },

      // Sample Target Wells
      {
        id: 'well-assam',
        title: 'Well Dossier: OIL-ASSAM-0012 (Tipam Sandstone)',
        category: 'Wells',
        icon: <Crosshair className="w-4 h-4 text-primary" />,
        keywords: ['assam', 'oil-assam', 'well', 'stratigraphy'],
        perform: () => router.push('/nearby-wells/OIL-ASSAM-0012'),
      },
      {
        id: 'well-wl442',
        title: 'Well Dossier: WL-442 (Telemetry Target)',
        category: 'Wells',
        icon: <Crosshair className="w-4 h-4 text-primary" />,
        keywords: ['wl-442', 'wl442', 'benchmark', 'sensor'],
        perform: () => router.push('/nearby-wells/WL-442'),
      },
    ],
    [resolvedTheme, router, toggleTheme]
  );

  const filtered = useMemo(() => {
    if (!query.trim()) return commands;
    const q = query.toLowerCase().trim();
    return commands.filter((cmd) => {
      if (cmd.title.toLowerCase().includes(q)) return true;
      if (cmd.category.toLowerCase().includes(q)) return true;
      if (cmd.keywords?.some((k) => k.toLowerCase().includes(q))) return true;
      return false;
    });
  }, [commands, query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % filtered.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const selected = filtered[selectedIndex];
      if (selected) {
        selected.perform();
        setIsOpen(false);
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 p-4 animate-fade-in"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/40 dark:bg-black/70 backdrop-blur-xs transition-opacity"
        onClick={() => setIsOpen(false)}
      />

      {/* Palette Container */}
      <div className="relative w-full max-w-xl rounded-2xl bg-surface border border-default shadow-modal overflow-hidden animate-scale-in flex flex-col">
        {/* Search Input Bar */}
        <div className="flex items-center px-4 py-3.5 border-b border-default gap-3">
          <Search className="w-4 h-4 text-muted shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Type a command, page, or well name..."
            className="w-full bg-transparent text-sm text-heading placeholder:text-muted/70 focus:outline-none"
          />
          <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 text-[10px] font-mono text-muted bg-surface-subtle border border-default rounded-md">
            ESC
          </kbd>
        </div>

        {/* Results List */}
        <div className="max-h-80 overflow-y-auto p-2 divide-y divide-default/40">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted">
              No results found for &ldquo;{query}&rdquo;
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    item.perform();
                    setIsOpen(false);
                  }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={cn(
                    'w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-colors',
                    isSelected
                      ? 'bg-primary-50 dark:bg-primary/15 text-primary'
                      : 'hover:bg-surface-subtle text-heading'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0 pr-2">
                    <span className="shrink-0">{item.icon}</span>
                    <span className="text-xs font-medium truncate">{item.title}</span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] uppercase font-semibold text-muted tracking-wider">
                      {item.category}
                    </span>
                    {isSelected && (
                      <CornerDownLeft className="w-3.5 h-3.5 text-primary" />
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer shortcuts */}
        <div className="flex items-center justify-between px-4 py-2 border-t border-default bg-surface-subtle/50 text-[11px] text-muted font-mono">
          <div className="flex items-center gap-2">
            <span>↑↓ Navigate</span>
            <span>↵ Select</span>
            <span>ESC Close</span>
          </div>
          <span className="text-primary font-sans font-medium">eRTMAC-NWIS</span>
        </div>
      </div>
    </div>
  );
}
