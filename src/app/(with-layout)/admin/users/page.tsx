import { UserManagementPanel } from '@/components/auth/UserManagementPanel';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '계정 관리 | GEO Generator',
};

export default function AdminUsersPage() {
  return (
    <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12 flex flex-col items-center">
      <UserManagementPanel />
    </main>
  );
}
