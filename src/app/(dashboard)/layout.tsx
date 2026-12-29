import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import AppShell from '@/components/layout/AppShell';
import { Profile } from '@/types/lms';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const { data: profileData } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  const profile: Profile = (profileData as Profile) || {
    id: user.id,
    role: (user.app_metadata?.role as 'lecturer' | 'student') || 'student',
    full_name: (user.user_metadata?.full_name as string) || user.email || 'Pengguna',
    email: user.email || null,
    nim: null,
    nidn: null,
    avatar_url: null,
    must_change_password: false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  let pendingCount = 0;
  if (profile.role === 'lecturer') {
    const { count } = await supabase
      .from('submissions')
      .select('id', { count: 'exact', head: true })
      .in('grading_status', ['pending', 'ai_draft']);
    pendingCount = count || 0;
  } else {
    const { count } = await supabase
      .from('assignments')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'published');
    pendingCount = count || 0;
  }

  return (
    <AppShell profile={profile} pendingCount={pendingCount}>
      {children}
    </AppShell>
  );
}
