import React from 'react';
import { cn } from '@/lib/utils/helpers';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {}

export const Input = ({ className, ...props }: InputProps) => {
  return (
    <input
      className={cn(
        'w-full px-4 py-2.5 rounded-xl bg-white/90 text-slate-900 placeholder-slate-400 ring-1 ring-inset ring-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-0',
        'dark:bg-slate-900/80 dark:text-slate-100 dark:placeholder-slate-500 dark:ring-white/10',
        className
      )}
      {...props}
    />
  );
};

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  options: Array<{ value: string; label: string }>;
}

export const Select = ({ className, options, ...props }: SelectProps) => {
  return (
    <select
      className={cn(
        'w-full px-4 py-2.5 rounded-xl bg-white/90 text-slate-900 ring-1 ring-inset ring-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500',
        'dark:bg-slate-900/80 dark:text-slate-100 dark:ring-white/10',
        className
      )}
      {...props}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
};
