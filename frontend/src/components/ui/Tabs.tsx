'use client';

import React, { createContext, useContext, useState, ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type TabsVariant = 'underline' | 'pills';

interface TabsContextValue {
  activeTab: string;
  setActiveTab: (value: string) => void;
  variant: TabsVariant;
}

const TabsContext = createContext<TabsContextValue | undefined>(undefined);

function useTabs() {
  const context = useContext(TabsContext);
  if (!context) {
    throw new Error('Tabs components must be used within a Tabs wrapper');
  }
  return context;
}

export interface TabsProps extends React.HTMLAttributes<HTMLDivElement> {
  defaultValue: string;
  value?: string;
  onValueChange?: (value: string) => void;
  variant?: TabsVariant;
  children: ReactNode;
}

export function Tabs({
  defaultValue,
  value,
  onValueChange,
  variant = 'underline',
  children,
  className,
  ...props
}: TabsProps) {
  const [internalTab, setInternalTab] = useState(defaultValue);
  const activeTab = value !== undefined ? value : internalTab;

  const setActiveTab = (newVal: string) => {
    if (value === undefined) setInternalTab(newVal);
    onValueChange?.(newVal);
  };

  return (
    <TabsContext.Provider value={{ activeTab, setActiveTab, variant }}>
      <div className={cn('w-full', className)} {...props}>
        {children}
      </div>
    </TabsContext.Provider>
  );
}

export interface TabsListProps extends React.HTMLAttributes<HTMLDivElement> {}

export function TabsList({ className, children, ...props }: TabsListProps) {
  const { variant } = useTabs();

  return (
    <div
      role="tablist"
      className={cn(
        variant === 'pills'
          ? 'inline-flex items-center p-1 bg-surface-subtle border border-default rounded-xl gap-1 mb-4'
          : 'flex border-b border-default mb-4 gap-6',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export interface TabsTriggerProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  value: string;
}

export function TabsTrigger({ value, className, children, ...props }: TabsTriggerProps) {
  const { activeTab, setActiveTab, variant } = useTabs();
  const isActive = activeTab === value;

  return (
    <button
      type="button"
      role="tab"
      aria-selected={isActive}
      onClick={() => setActiveTab(value)}
      className={cn(
        'font-medium text-xs sm:text-sm transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded-lg select-none',
        variant === 'pills'
          ? cn(
              'px-3.5 py-1.5 rounded-lg',
              isActive
                ? 'bg-surface text-heading font-semibold shadow-xs border border-default'
                : 'text-muted hover:text-heading hover:bg-surface/50'
            )
          : cn(
              'pb-3 pt-1 border-b-2 -mb-px rounded-none',
              isActive
                ? 'border-primary text-primary font-semibold'
                : 'border-transparent text-muted hover:text-heading hover:border-slate-300 dark:hover:border-slate-700'
            ),
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export interface TabsContentProps extends React.HTMLAttributes<HTMLDivElement> {
  value: string;
}

export function TabsContent({ value, className, children, ...props }: TabsContentProps) {
  const { activeTab } = useTabs();

  if (activeTab !== value) {
    return null;
  }

  return (
    <div
      role="tabpanel"
      className={cn('animate-fade-in focus:outline-none', className)}
      {...props}
    >
      {children}
    </div>
  );
}
