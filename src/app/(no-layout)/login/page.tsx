import { LoginForm } from '@/components/auth/LoginForm';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '로그인 | GEO Generator',
};

interface LoginPageProps {
  searchParams: Promise<{ from?: string }>;
}

// Only allow same-site relative paths as a post-login redirect target, so a
// crafted `from` query value can't send the user off-site (open redirect).
const sanitizeRedirect = (from: string | undefined): string => {
  if (from && from.startsWith('/') && !from.startsWith('//')) {
    return from;
  }
  return '/';
};

export default async function LoginPage({
  searchParams,
}: Readonly<LoginPageProps>) {
  const { from } = await searchParams;

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <LoginForm redirectTo={sanitizeRedirect(from)} />
    </div>
  );
}
