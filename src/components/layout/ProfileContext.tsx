'use client';

import { createContext, useContext } from 'react';
import { Profile } from '@/types/lms';

const ProfileContext = createContext<Profile | null>(null);

export function ProfileProvider({
  profile,
  children,
}: {
  profile: Profile;
  children: React.ReactNode;
}) {
  return (
    <ProfileContext.Provider value={profile}>{children}</ProfileContext.Provider>
  );
}

export function useCurrentProfile(): Profile | null {
  return useContext(ProfileContext);
}
