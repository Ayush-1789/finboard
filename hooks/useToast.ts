import { useEffect, useState } from 'react';
import { toast, ToastData } from '@/lib/utils/toast';

export const useToast = () => {
  const [toasts, setToasts] = useState<ToastData[]>([]);

  useEffect(() => {
    const unsubscribe = toast.subscribe(setToasts);
    return () => {
      unsubscribe();
    };
  }, []);

  return {
    toasts,
    toast,
  };
};
