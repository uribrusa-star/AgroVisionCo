'use client';

import React, { useMemo, useRef } from 'react';
import { Calendar, X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DateFilterInputProps {
  value: string; // YYYY-MM-DD or ''
  onChange: (value: string) => void;
  className?: string;
}

function formatYmdToDisplay(ymd: string): string {
  const parts = ymd.split('-');
  if (parts.length !== 3) return ymd;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function DateFilterInput({ value, onChange, className }: DateFilterInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const todayDisplay = useMemo(() => {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }, []);

  const isActive = Boolean(value);

  const openPicker = () => {
    const el = inputRef.current;
    if (!el) return;
    try {
      if (typeof el.showPicker === 'function') {
        el.showPicker();
      } else {
        el.focus();
      }
    } catch {
      el.focus();
    }
  };

  return (
    <div
      onClick={openPicker}
      className={cn(
        'relative h-9 rounded-md border flex items-center px-2.5 gap-2 transition-colors min-w-0 select-none cursor-pointer',
        isActive
          ? 'bg-[#0D2618]/[0.06] border-[#0D2618]/50 text-[#0D2618] dark:bg-primary/15 dark:border-primary/60 dark:text-stone-100'
          : 'bg-[#FAF9F6] border-stone-200/90 text-stone-500 hover:border-stone-300 dark:bg-stone-950 dark:border-stone-800 dark:text-stone-400',
        className
      )}
    >
      <Calendar
        className={cn(
          'h-3.5 w-3.5 shrink-0 pointer-events-none',
          isActive ? 'text-[#0D2618] dark:text-emerald-400' : 'text-stone-400'
        )}
      />

      <span
        className={cn(
          'text-xs font-mono tabular-nums truncate flex-1 pointer-events-none',
          isActive ? 'font-semibold text-[#0D2618] dark:text-stone-100' : 'text-stone-500 dark:text-stone-400'
        )}
      >
        {isActive ? formatYmdToDisplay(value) : todayDisplay}
      </span>

      <input
        ref={inputRef}
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onClick={(e) => {
          e.stopPropagation();
          openPicker();
        }}
        aria-label="Filtrar por fecha"
        className={cn(
          'absolute inset-y-0 left-0 opacity-0 cursor-pointer h-full',
          isActive ? 'right-7 w-[calc(100%-1.75rem)]' : 'right-0 w-full'
        )}
      />

      {isActive && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onChange('');
          }}
          className="relative z-10 p-0.5 rounded hover:bg-stone-200/70 dark:hover:bg-stone-800 text-stone-500 hover:text-[#0D2618] dark:hover:text-stone-100 shrink-0"
          aria-label="Limpiar filtro de fecha"
          title="Limpiar fecha"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
