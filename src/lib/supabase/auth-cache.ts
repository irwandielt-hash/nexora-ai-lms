import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import { Profile } from '@/types/lms';

/**
 * Request-scoped cached auth + profile loader.
 * Prevents duplicate Supabase Auth & profiles round-trips between layout.tsx and page.tsx.
 */
export const getCachedAuthContext = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { supabase, user: null, profile: null };
  }

  const { data: profileData } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  const profile: Profile = (profileData as Profile) || {
    id: user.id,
    role: (user.app_metadata?.role as 'lecturer' | 'student') || 'student',
    full_name:
      (user.user_metadata?.full_name as string) || user.email || 'Pengguna',
    email: user.email || null,
    nim: null,
    nidn: null,
    avatar_url: null,
    must_change_password: false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  return { supabase, user, profile };
});
