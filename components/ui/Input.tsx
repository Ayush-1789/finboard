import React, { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils/helpers';

interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'className'> {
  className?: string;
}

export const Input = ({ className, ...props }: InputProps) => {
  return (
    <input
      className={cn(
        'w-full px-4 py-2.5 rounded-xl bg-white/90 text-slate-900 placeholder-slate-400 ring-1 ring-inset ring-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-0 transition-colors duration-200 ease-out',
        'dark:bg-slate-900/80 dark:text-slate-100 dark:placeholder-slate-500 dark:ring-white/10',
        // Hide number input spinners
        '[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none',
        className
      )}
      {...props}
    />
  );
};

interface SelectProps {
  options: Array<{ value: string; label: string }>;
  value?: string;
  defaultValue?: string;
  onChange?: (event: { target: { value: string } }) => void;
  disabled?: boolean;
  name?: string;
  id?: string;
  className?: string;
}

export const Select = ({
  className,
  options,
  value,
  defaultValue,
  onChange,
  disabled,
  name,
  id,
}: SelectProps) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [internalValue, setInternalValue] = useState(() => {
    const initial = value ?? defaultValue ?? options[0]?.value ?? '';
    return String(initial);
  });

  // Sync internal value with controlled value prop
  const selectedValue = value !== undefined ? String(value) : internalValue;

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (!wrapperRef.current) return;
      if (!wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const selectedOption =
    options.find((option) => String(option.value) === selectedValue) ?? options[0];

  const handleSelect = (nextValue: string) => {
    if (disabled) return;
    if (value === undefined) setInternalValue(nextValue);
    onChange?.({ target: { value: nextValue } });
    setOpen(false);
  };

  return (
    <div ref={wrapperRef} className="relative w-full">
      {name && <input type="hidden" name={name} value={selectedValue} />}
      <button
        type="button"
        id={id}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cn(
          'w-full flex items-center justify-between pl-3 pr-10 py-2.5 rounded-xl bg-white/90 text-slate-900 ring-1 ring-inset ring-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all duration-200 ease-out',
          'dark:bg-slate-900/80 dark:text-slate-100 dark:ring-white/10',
          disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer',
          className
        )}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="truncate">{selectedOption?.label ?? 'Select'}</span>
        <svg
          className={cn(
            'absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500 dark:text-slate-400 transition-transform duration-200',
            open ? 'rotate-180' : 'rotate-0'
          )}
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 10.94l3.71-3.71a.75.75 0 111.06 1.06l-4.24 4.24a.75.75 0 01-1.06 0L5.21 8.29a.75.75 0 01.02-1.08z"
            clipRule="evenodd"
          />
        </svg>
      </button>
      <div
        role="listbox"
        className={cn(
          'absolute left-0 right-0 mt-2 z-20 max-h-64 overflow-auto rounded-xl bg-white dark:bg-slate-900 ring-1 ring-slate-200 dark:ring-white/10 shadow-lg',
          'transform transition-all duration-150 ease-out origin-top',
          open
            ? 'opacity-100 scale-100 translate-y-0'
            : 'opacity-0 scale-95 -translate-y-1 pointer-events-none'
        )}
      >
        {options.map((option) => {
          const isSelected = String(option.value) === selectedValue;
          return (
            <button
              key={option.value}
              type="button"
              role="option"
              aria-selected={isSelected}
              className={cn(
                'w-full text-left px-3 py-2 text-sm transition-colors',
                'hover:bg-slate-100 dark:hover:bg-slate-800',
                isSelected
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                  : 'text-slate-700 dark:text-slate-200'
              )}
              onClick={() => handleSelect(String(option.value))}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};
