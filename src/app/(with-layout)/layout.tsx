import { AppHeader } from '@/components/AppHeader';
import { Footer } from '@/components/Footer';
import { GenerationStatusProvider } from '@/components/GenerationStatusProvider';
import { getSession } from '@/lib/auth/session';

export default async function WithLayoutLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await getSession();

  return (
    <div className="min-h-screen flex flex-col font-sans transition-colors">
      <GenerationStatusProvider>
        <AppHeader
          session={session ? { email: session.email, role: session.role } : null}
        />
        {children}
        <Footer />
      </GenerationStatusProvider>
    </div>
  );
}
