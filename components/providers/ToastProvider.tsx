'use client';

import React from 'react';
import { ToastContainer } from '@/components/ui/ToastContainer';
import { useToast } from '@/hooks/useToast';

export const ToastProvider: React.FC = () => {
  const { toasts, toast } = useToast();

  return <ToastContainer toasts={toasts} onClose={(id) => toast.remove(id)} />;
};
