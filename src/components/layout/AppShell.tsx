'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Profile } from '@/types/lms';
import {
  ArrowRight,
  Bell,
  BookOpen,
  Bot,
  CalendarCheck,
  ChevronDown,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  KeyRound,
  LayoutGrid,
  Loader2,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  Sparkles,
  Users,
  X,
} from 'lucide-react';

interface AppShellProps {
  profile: Profile;
  pendingCount: number;
  children: React.ReactNode;
}

export default function AppShell({
  profile,
  pendingCount,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [navigatingHref, setNavigatingHref] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(
    Boolean(profile.must_change_password)
  );
  const [newPassword, setNewPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMessage, setPwMessage] = useState<string | null>(null);

  useEffect(() => {
    setNavigatingHref(null);
  }, [pathname]);

  function startNav(href: string) {
    const cleanTarget = href.split('?')[0];
    if (cleanTarget !== pathname) {
      setNavigatingHref(cleanTarget);
    }
    setMobileOpen(false);
  }

  const isLecturer = profile.role === 'lecturer';

  const navItems = [
    { href: '/', label: 'Dashboard', icon: LayoutGrid },
    { href: '/classes', label: 'Kelas & RPS', icon: BookOpen },
    ...(isLecturer
      ? [{ href: '/students', label: 'Mahasiswa', icon: Users }]
      : []),
    { href: '/attendance', label: 'Absensi', icon: CalendarCheck },
    { href: '/assignments', label: 'Tugas & Rubrik', icon: FileText },
    { href: '/quizzes', label: 'Quiz', icon: HelpCircle },
    { href: '/gradebook', label: 'Nilai & SIAKAD', icon: FileSpreadsheet },
    ...(isLecturer
      ? [{ href: '/mcp-settings', label: 'AI MCP Server', icon: Bot }]
      : []),
  ];

  const quickActions = isLecturer
    ? [
        { href: '/classes?new=1', label: 'Tambah Kelas', icon: BookOpen },
        { href: '/students?import=1', label: 'Impor Mahasiswa', icon: Users },
        { href: '/attendance', label: 'Catat Absensi', icon: CalendarCheck },
        { href: '/assignments?new=1', label: 'Buat Tugas & Rubrik', icon: ClipboardCheck },
        { href: '/gradebook', label: 'Ekspor SIAKAD (.xlsx)', icon: FileSpreadsheet },
      ]
    : [
        { href: '/classes', label: 'Lihat Materi & RPS', icon: BookOpen },
        { href: '/assignments', label: 'Kumpul Tautan Drive', icon: FileText },
        { href: '/quizzes', label: 'Kerjakan Quiz Aktif', icon: HelpCircle },
        { href: '/gradebook', label: 'Pantau Nilai Saya', icon: FileSpreadsheet },
      ];

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setProfileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 6) {
      setPwMessage('Kata sandi minimal 6 karakter.');
      return;
    }
    setPwSaving(true);
    setPwMessage(null);

    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      setPwMessage(error.message);
      setPwSaving(false);
      return;
    }

    await supabase
      .from('profiles')
      .update({ must_change_password: false })
      .eq('id', profile.id);

    setPwSaving(false);
    setNewPassword('');
    setPasswordModalOpen(false);
    router.refresh();
  }

  const initials = profile.full_name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join('');

  const filteredNav = [...navItems, ...quickActions].filter((item) =>
    item.label.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#0D253F] text-white select-none">
      {/* Brand Header matching mockup */}
      <div className="h-[68px] px-5 flex items-center justify-between border-b border-white/[0.07] shrink-0">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#14B8A6] to-[#0D9488] flex items-center justify-center shadow-sm">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path d="M4 6L12 19L20 6H15.5L12 12.2L8.5 6H4Z" fill="white" />
              <circle cx="12" cy="5.5" r="2" fill="#99F6E4" />
            </svg>
          </div>
          <span className="text-[17px] font-bold tracking-tight text-white">
            Nexora LMS
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-300 hover:bg-white/10"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Scrollable Nav + Quick Actions */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const currentPath = navigatingHref || pathname;
            const active =
              item.href === '/'
                ? currentPath === '/'
                : currentPath.startsWith(item.href);
            const isLoadingThis = navigatingHref === item.href;

            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                onClick={() => startNav(item.href)}
                className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-[13.5px] font-medium transition-all active:scale-[0.98] ${
                  active
                    ? 'bg-[#15626D] text-white shadow-sm shadow-black/15'
                    : 'text-slate-300/90 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-[18px] h-[18px] shrink-0 ${
                      active ? 'text-[#5EEAD4]' : 'text-slate-400'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {isLoadingThis && (
                  <Loader2 className="w-3.5 h-3.5 text-[#5EEAD4] animate-spin shrink-0" />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Quick Actions Section matching mockup */}
        <div className="pt-4 border-t border-white/[0.08]">
          <div className="px-3.5 mb-2 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Quick Actions
            </span>
            <Link
              href={isLecturer ? '/classes?new=1' : '/assignments'}
              onClick={() => startNav(isLecturer ? '/classes' : '/assignments')}
              className="text-slate-400 hover:text-white transition"
              title="Aksi Cepat"
            >
              <Plus className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="space-y-0.5">
            {quickActions.map((act) => {
              const Icon = act.icon;
              return (
                <Link
                  key={act.label}
                  href={act.href}
                  onClick={() => startNav(act.href)}
                  className="flex items-center gap-2.5 px-3.5 py-2 rounded-lg text-[12.5px] text-slate-300/85 hover:text-white hover:bg-white/[0.06] active:scale-[0.98] transition"
                >
                  <Icon className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="truncate">{act.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Teal Gradient Card matching mockup's "Upgrade to Pro" card */}
      <div className="p-3.5 shrink-0">
        <div
          className="rounded-2xl p-4 text-white relative overflow-hidden"
          style={{
            background: 'linear-gradient(135deg, #10A39A 0%, #0C7E8C 100%)',
          }}
        >
          <div className="flex items-center gap-1.5 mb-1">
            <Sparkles className="w-4 h-4 text-teal-100" />
            <p className="text-sm font-bold">
              {isLecturer ? 'AI MCP Ready' : 'Zero-Blob Drive'}
            </p>
          </div>
          <p className="text-[11.5px] text-teal-50/90 leading-relaxed mb-3.5">
            {isLecturer
              ? 'Hubungkan Gemini & ChatGPT langsung ke kelas, rubrik, dan absensi.'
              : 'Kumpulkan tugas via tautan Google Drive yang dapat diakses publik.'}
          </p>
          <Link
            href={isLecturer ? '/mcp-settings' : '/assignments'}
            onClick={() => setMobileOpen(false)}
            className="w-full py-2 px-3 rounded-xl bg-white text-[#0D253F] font-semibold text-xs flex items-center justify-between hover:bg-teal-50 transition shadow-sm"
          >
            <span>{isLecturer ? 'Kelola MCP Key' : 'Kumpulkan Tugas'}</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#0D9488]" />
          </Link>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F7FA]">
      {/* Instant Top Navigation Progress Bar */}
      {navigatingHref && (
        <div className="fixed top-0 left-0 right-0 h-[3px] z-[60] bg-teal-100/70 overflow-hidden pointer-events-none">
          <div className="h-full w-1/2 bg-gradient-to-r from-[#0D9488] via-[#14B8A6] to-[#0D9488] lms-nav-progress" />
        </div>
      )}

      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 fixed inset-y-0 left-0 z-30">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-[264px] max-w-[82vw] h-full z-10">
            {SidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[248px] flex flex-col min-w-0">
        {/* Top White Header matching mockup */}
        <header className="h-[68px] bg-white border-b border-[#E8EEF4] sticky top-0 z-20 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100"
              aria-label="Menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Cari kelas, mahasiswa, tugas, quiz..."
                className="w-full pl-10 pr-14 py-2 text-[13px] bg-[#F4F7FA] border border-[#E8EEF4] rounded-xl text-slate-700 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488] transition"
              />
              <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 bg-white border border-slate-200 rounded-md absolute right-2.5 top-1/2 -translate-y-1/2">
                ⌘ K
              </span>

              {searchOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setSearchOpen(false)}
                  />
                  <div className="absolute left-0 right-0 top-12 bg-white border border-[#E8EEF4] rounded-2xl shadow-xl p-2 z-40 max-h-72 overflow-y-auto">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-3 py-1.5">
                      Navigasi Cepat
                    </p>
                    {filteredNav.length === 0 ? (
                      <p className="text-xs text-slate-400 px-3 py-4 text-center">
                        Tidak ada menu yang cocok.
                      </p>
                    ) : (
                      filteredNav.map((item, i) => {
                        const Icon = item.icon;
                        return (
                          <Link
                            key={`${item.href}-${i}`}
                            href={item.href}
                            onClick={() => {
                              setSearchOpen(false);
                              setSearchQuery('');
                            }}
                            className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 hover:bg-[#F4F7FA] hover:text-[#0D9488] transition"
                          >
                            <Icon className="w-4 h-4 text-slate-400" />
                            <span>{item.label}</span>
                          </Link>
                        );
                      })
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Right Header Action Icons + User Profile matching mockup */}
          <div className="flex items-center gap-2 sm:gap-3">
            {isLecturer && (
              <Link
                href="/classes?new=1"
                title="Buat Kelas Baru"
                className="w-9 h-9 rounded-full bg-[#0D9488] hover:bg-[#0B7F75] text-white flex items-center justify-center shadow-sm transition"
              >
                <Plus className="w-4 h-4" />
              </Link>
            )}

            {isLecturer && (
              <Link
                href="/mcp-settings"
                title="Pengaturan Remote MCP"
                className="hidden sm:flex w-9 h-9 rounded-full text-slate-500 hover:text-[#0D253F] hover:bg-slate-100 items-center justify-center transition"
              >
                <Bot className="w-[18px] h-[18px]" />
              </Link>
            )}

            <Link
              href="/assignments"
              title="Notifikasi Tugas & Penilaian"
              className="relative w-9 h-9 rounded-full text-slate-500 hover:text-[#0D253F] hover:bg-slate-100 flex items-center justify-center transition"
            >
              <Bell className="w-[18px] h-[18px]" />
              {pendingCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#F05A3F] text-white text-[10px] font-bold flex items-center justify-center">
                  {pendingCount > 9 ? '9+' : pendingCount}
                </span>
              )}
            </Link>

            <Link
              href="/gradebook"
              title="Rekap Nilai & Ekspor SIAKAD"
              className="hidden sm:flex w-9 h-9 rounded-full text-slate-500 hover:text-[#0D253F] hover:bg-slate-100 items-center justify-center transition"
            >
              <FileSpreadsheet className="w-[18px] h-[18px]" />
            </Link>

            <div className="h-6 w-px bg-slate-200 hidden sm:block mx-0.5" />

            {/* Profile Pill */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((p) => !p)}
                className="flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-full hover:bg-slate-50 transition cursor-pointer"
              >
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#0D253F] to-[#15626D] text-white text-xs font-bold flex items-center justify-center shadow-xs">
                  {initials || 'U'}
                </div>
                <div className="hidden md:block text-left">
                  <p className="text-[13px] font-bold text-[#0F172A] leading-tight max-w-[150px] truncate">
                    {profile.full_name}
                  </p>
                  <p className="text-[11px] text-[#64748B] leading-tight">
                    {isLecturer
                      ? 'Dosen Pengampu'
                      : `Mahasiswa • ${profile.nim || 'Aktif'}`}
                  </p>
                </div>
                <ChevronDown className="w-4 h-4 text-slate-400 hidden md:block" />
              </button>

              {profileMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setProfileMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-56 bg-white border border-[#E8EEF4] rounded-2xl shadow-xl py-2 z-40">
                    <div className="px-4 py-2 border-b border-slate-100">
                      <p className="text-xs font-bold text-slate-900 truncate">
                        {profile.full_name}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {profile.email}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setPasswordModalOpen(true);
                      }}
                      className="w-full px-4 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                      <span>Ganti Kata Sandi</span>
                    </button>
                    {isLecturer && (
                      <Link
                        href="/mcp-settings"
                        onClick={() => setProfileMenuOpen(false)}
                        className="w-full px-4 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5"
                      >
                        <Settings className="w-3.5 h-3.5 text-slate-400" />
                        <span>Pengaturan AI MCP</span>
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full px-4 py-2 text-left text-xs font-semibold text-red-600 hover:bg-red-50 flex items-center gap-2.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Keluar</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Password Change Modal (also triggered if must_change_password = true) */}
      {passwordModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E8EEF4] shadow-2xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-[#0F172A]">
                {profile.must_change_password
                  ? 'Wajib Ganti Kata Sandi Awal'
                  : 'Ganti Kata Sandi'}
              </h3>
              {!profile.must_change_password && (
                <button
                  type="button"
                  onClick={() => setPasswordModalOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <p className="text-xs text-slate-500 mb-4">
              {profile.must_change_password
                ? 'Demi keamanan akun, harap buat kata sandi baru Anda sebelum melanjutkan.'
                : 'Masukkan kata sandi baru minimal 6 karakter.'}
            </p>
            {pwMessage && (
              <div className="mb-3 p-2.5 rounded-xl bg-red-50 text-red-700 text-xs">
                {pwMessage}
              </div>
            )}
            <form onSubmit={handleChangePassword} className="space-y-4">
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Kata sandi baru (minimal 6 karakter)"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 focus:border-[#0D9488]"
              />
              <div className="flex justify-end gap-2">
                {!profile.must_change_password && (
                  <button
                    type="button"
                    onClick={() => setPasswordModalOpen(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                  >
                    Batal
                  </button>
                )}
                <button
                  type="submit"
                  disabled={pwSaving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0D9488] hover:bg-[#0B7F75] rounded-xl disabled:opacity-60 cursor-pointer"
                >
                  {pwSaving ? 'Menyimpan...' : 'Simpan Kata Sandi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
