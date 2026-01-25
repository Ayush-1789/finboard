import { Header } from '@/components/dashboard/Header';
import { Dashboard } from '@/components/dashboard/Dashboard';

export default function Home() {
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 overflow-x-hidden">
      <Header />
      <Dashboard />
    </div>
  );
}
