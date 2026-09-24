import React, { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface ContentLayoutProps {
  children: ReactNode;
  className?: string;
  maxWidth?: 'full' | '7xl' | '6xl' | '5xl';
}

const maxWidthClasses = {
  'full': 'max-w-full',
  '7xl': 'max-w-7xl',
  '6xl': 'max-w-6xl',
  '5xl': 'max-w-5xl',
};

export function ContentLayout({ 
  children, 
  className, 
  maxWidth = '7xl' 
}: ContentLayoutProps) {
  return (
    <div
      data-page-shell
      className={cn(
        'page-shell page-enter space-y-6',
        maxWidthClasses[maxWidth],
        className
      )}
    >
      {children}
    </div>
  );
}

