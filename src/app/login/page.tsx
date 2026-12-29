'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
  ArrowRight,
  BookOpen,
  Bot,
  FileSpreadsheet,
  GraduationCap,
  Lock,
  Mail,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();

  const [email, setEmail] = useState('dosen@nexoralms.edu');
  const [password, setPassword] = useState('DosenLMS2026!');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (signInError) {
      setError('Email atau kata sandi tidak valid. Silakan periksa kembali.');
      setLoading(false);
      return;
    }

    router.push('/');
    router.refresh();
  }

  function fillDemo(role: 'lecturer' | 'student') {
    setError(null);
    if (role === 'lecturer') {
      setEmail('dosen@nexoralms.edu');
      setPassword('DosenLMS2026!');
    } else {
      setEmail('mhs1@nexoralms.edu');
      setPassword('Mahasiswa2026!');
    }
  }

  return (
    <div className="min-h-screen flex bg-[#F4F7FA]">
      {/* Left Brand Panel - Matching Dark Navy Mockup Sidebar */}
      <div className="hidden lg:flex lg:w-[46%] bg-[#0D253F] text-white flex-col justify-between p-12 relative overflow-hidden">
        <div
          className="absolute -right-24 -top-24 w-96 h-96 rounded-full opacity-20 blur-3xl pointer-events-none"
          style={{ background: 'radial-gradient(circle, #10A39A 0%, transparent 70%)' }}
        />
        <div
          className="absolute -left-24 -bottom-24 w-96 h-96 rounded-full opacity-15 blur-3xl pointer-events-none"
          style={{ background: 'radial-gradient(circle, #3B82C4 0%, transparent 70%)' }}
        />

        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#14B8A6] to-[#0D9488] flex items-center justify-center shadow-lg shadow-teal-950/40">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <path
                d="M4 6L12 19L20 6H15.5L12 12.2L8.5 6H4Z"
                fill="white"
              />
              <circle cx="12" cy="5.5" r="2" fill="#99F6E4" />
            </svg>
          </div>
          <div>
            <span className="text-xl font-bold tracking-tight">Nexora LMS</span>
            <p className="text-xs text-teal-300/80 font-medium">
              Personal AI-Ready Learning Management System
            </p>
          </div>
        </div>

        <div className="relative z-10 space-y-6 max-w-md">
          <h1 className="text-3xl font-bold leading-tight tracking-tight">
            Kelola Perkuliahan, Rubrik AI, dan Ekspor Nilai SIAKAD dalam Satu Ruang.
          </h1>
          <p className="text-slate-300 text-sm leading-relaxed">
            Dirancang khusus untuk dosen tunggal dengan arsitektur Zero-Blob Google Drive,
            keamanan Supabase Row Level Security, dan koneksi Remote MCP native untuk Gemini &amp; ChatGPT.
          </p>

          <div className="grid grid-cols-1 gap-3 pt-2">
            <div className="flex items-start gap-3.5 bg-white/5 border border-white/10 rounded-xl p-3.5">
              <div className="w-9 h-9 rounded-lg bg-[#0D9488]/25 text-teal-300 flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold">Remote MCP Native (/api/mcp)</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  10 tool AI untuk telaah tugas Drive, rubrik draft, materi RPS, dan absensi.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 bg-white/5 border border-white/10 rounded-xl p-3.5">
              <div className="w-9 h-9 rounded-lg bg-[#3B82C4]/25 text-sky-300 flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold">Ekspor SIAKAD Presisi (4 Sheet)</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Sheet RPS, Skala-Nilai, Komponen 100%, dan Daftar-Nilai lengkap dengan idkrs.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 bg-white/5 border border-white/10 rounded-xl p-3.5">
              <div className="w-9 h-9 rounded-lg bg-[#F05A3F]/25 text-orange-300 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold">Zero-Blob &amp; Keamanan RLS</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Validasi tautan Drive 2 lapis dan isolasi ketat kunci jawaban quiz di PostgreSQL.
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-slate-400">
          Terhubung ke Supabase PostgreSQL &bull; Region Singapore (ap-southeast-1)
        </p>
      </div>

      {/* Right Login Form */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden flex items-center gap-2.5 justify-center">
            <div className="w-9 h-9 rounded-xl bg-[#0D253F] flex items-center justify-center">
              <BookOpen className="w-5 h-5 text-teal-400" />
            </div>
            <span className="text-xl font-bold text-[#0D253F]">Nexora LMS</span>
          </div>

          <div className="lms-card p-8">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-[#0F172A] tracking-tight">
                Masuk ke Portal LMS
              </h2>
              <p className="text-sm text-[#64748B] mt-1">
                Gunakan akun Dosen atau akun Mahasiswa yang terdaftar.
              </p>
            </div>

            {/* Quick Demo Account Switcher */}
            <div className="mb-5 p-3 rounded-xl bg-[#F4F7FA] border border-[#E8EEF4]">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-2">
                Akses Cepat Akun Demo (Supabase Auth)
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => fillDemo('lecturer')}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                    email === 'dosen@nexoralms.edu'
                      ? 'bg-[#0D253F] text-white border-[#0D253F]'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-teal-500'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Dosen (Admin)</span>
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo('student')}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                    email === 'mhs1@nexoralms.edu'
                      ? 'bg-[#0D9488] text-white border-[#0D9488]'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-teal-500'
                  }`}
                >
                  <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                  <span>Mahasiswa</span>
                </button>
              </div>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                {error}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Email Institusi / Akun
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="dosen@nexoralms.edu"
                    className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 focus:border-[#0D9488] transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Kata Sandi
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 focus:border-[#0D9488] transition"
                  />
                </div>
              </div>

              <button
                id="login-submit"
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-[#0D9488] hover:bg-[#0B7F75] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm shadow-teal-900/10 transition disabled:opacity-60 cursor-pointer"
              >
                {loading ? (
                  <span>Memverifikasi sesi...</span>
                ) : (
                  <>
                    <span>Masuk ke Dashboard</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-slate-100 text-[11px] text-slate-500 space-y-1">
              <p>
                <strong>Dosen:</strong> <code>dosen@nexoralms.edu</code> / <code>DosenLMS2026!</code>
              </p>
              <p>
                <strong>Mahasiswa:</strong> <code>mhs1@nexoralms.edu</code> / <code>Mahasiswa2026!</code>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
