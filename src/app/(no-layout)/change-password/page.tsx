import { ChangePasswordForm } from '@/components/auth/ChangePasswordForm';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '비밀번호 변경 | GEO Generator',
};

export default function ChangePasswordPage() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <ChangePasswordForm />
    </div>
  );
}
