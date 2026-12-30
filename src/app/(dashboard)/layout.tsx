import { redirect } from 'next/navigation';
import { getCachedAuthContext } from '@/lib/supabase/auth-cache';
import AppShell from '@/components/layout/AppShell';
import { ProfileProvider } from '@/components/layout/ProfileContext';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { supabase, user, profile } = await getCachedAuthContext();

  if (!user || !profile) {
    redirect('/login');
  }

  const countPromise =
    profile.role === 'lecturer'
      ? supabase
          .from('submissions')
          .select('id', { count: 'exact', head: true })
          .in('grading_status', ['pending', 'ai_draft'])
      : supabase
          .from('assignments')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'published');

  const { count } = await countPromise;

  return (
    <ProfileProvider profile={profile}>
      <AppShell profile={profile} pendingCount={count || 0}>
        {children}
      </AppShell>
    </ProfileProvider>
  );
}
