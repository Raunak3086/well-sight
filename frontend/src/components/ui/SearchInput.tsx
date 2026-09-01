'use client';

import React, { useState } from 'react';
import { cn } from '@/lib/utils';
import { Search, X } from 'lucide-react';

export interface SearchInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  onSearch?: (value: string) => void;
  defaultValue?: string;
}

export const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(
  ({ className, onSearch, placeholder = 'Search...', defaultValue = '', ...props }, ref) => {
    const [value, setValue] = useState(defaultValue);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const newValue = e.target.value;
      setValue(newValue);
      onSearch?.(newValue);
    };

    const handleClear = () => {
      setValue('');
      onSearch?.('');
    };

    return (
      <div className={cn('relative flex items-center w-full', className)}>
        <Search className="absolute left-3 w-4 h-4 text-muted pointer-events-none" />
        <input
          ref={ref}
          type="text"
          value={value}
          onChange={handleChange}
          placeholder={placeholder}
          className="w-full pl-9 pr-9 py-2 text-sm bg-slate-100 border-none rounded-lg text-heading focus:outline-none focus:ring-2 focus:ring-primary focus:bg-white transition-colors placeholder:text-muted"
          {...props}
        />
        {value && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-2 p-1 text-muted hover:text-heading focus:outline-none rounded-full hover:bg-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    );
  }
);
SearchInput.displayName = 'SearchInput';
