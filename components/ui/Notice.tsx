import React from 'react';
import { cn } from '@/lib/utils/helpers';

interface NoticeProps {
  title: string;
  description?: string;
  tone?: 'warning' | 'info';
  className?: string;
}

export const Notice = ({ title, description, tone = 'info', className }: NoticeProps) => {
  const toneStyles = {
    warning:
      'border-amber-200/60 bg-amber-50/80 text-amber-900 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-100',
    info: 'border-blue-200/60 bg-blue-50/80 text-blue-900 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-100',
  };

  const roleMap = {
    warning: 'alert',
    info: 'status',
  } as const;

  return (
    <div
      role={roleMap[tone]}
      className={cn(
        'rounded-xl border px-4 py-3 text-sm backdrop-blur',
        toneStyles[tone],
        className
      )}
    >
      <div className="font-semibold">{title}</div>
      {description && <div className="mt-1 opacity-80">{description}</div>}
    </div>
  );
};
