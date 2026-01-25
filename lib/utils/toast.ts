import { ToastType } from '@/components/ui/Toast';

export interface ToastData {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
  duration?: number;
}

type ToastListener = (toasts: ToastData[]) => void;

class ToastManager {
  private toasts: ToastData[] = [];
  private listeners: Set<ToastListener> = new Set();

  subscribe(listener: ToastListener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    this.listeners.forEach((listener) => listener([...this.toasts]));
  }

  private add(type: ToastType, title: string, message?: string, duration?: number) {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const toast: ToastData = {
      id,
      type,
      title,
      message,
      duration: duration ?? 5000,
    };

    this.toasts.push(toast);
    this.notify();

    return id;
  }

  remove(id: string) {
    this.toasts = this.toasts.filter((toast) => toast.id !== id);
    this.notify();
  }

  success(title: string, message?: string, duration?: number) {
    return this.add('success', title, message, duration);
  }

  error(title: string, message?: string, duration?: number) {
    return this.add('error', title, message, duration);
  }

  warning(title: string, message?: string, duration?: number) {
    return this.add('warning', title, message, duration);
  }

  info(title: string, message?: string, duration?: number) {
    return this.add('info', title, message, duration);
  }

  clear() {
    this.toasts = [];
    this.notify();
  }
}

export const toast = new ToastManager();
