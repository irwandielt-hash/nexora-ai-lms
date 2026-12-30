'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
  Bot,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  XCircle,
} from 'lucide-react';

function OAuthAuthorizeContent() {
  const params = useSearchParams();
  const supabase = createClient();

  const clientId = params.get('client_id') || '';
  const redirectUri = params.get('redirect_uri') || '';
  const codeChallenge = params.get('code_challenge') || '';
  const codeChallengeMethod = params.get('code_challenge_method') || 'S256';
  const state = params.get('state') || '';
  const scope = params.get('scope') || 'mcp:tools';
  const resource = params.get('resource') || '';

  const [checkingSession, setCheckingSession] = useState(true);
  const [lecturerName, setLecturerName] = useState<string | null>(null);
  const [authTab, setAuthTab] = useState<'password' | 'apikey'>('password');
  const [email, setEmail] = useState('dosen@nexoralms.edu');
  const [password, setPassword] = useState('');
  const [personalKey, setPersonalKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const { data: prof } = await supabase
          .from('profiles')
          .select('full_name, role')
          .eq('id', user.id)
          .single();
        if (prof?.role === 'lecturer') {
          setLecturerName(prof.full_name);
        }
      }
      setCheckingSession(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const friendlyClient = (() => {
    const low = `${clientId} ${redirectUri}`.toLowerCase();
    if (low.includes('gemini') || low.includes('google')) return 'Google Gemini';
    if (low.includes('openai') || low.includes('chatgpt')) return 'ChatGPT';
    if (low.includes('claude') || low.includes('anthropic')) return 'Claude';
    return 'AI MCP Connector';
  })();

  async function handleApprove(mode: 'session' | 'password' | 'apikey') {
    setSubmitting(true);
    setError(null);

    const res = await fetch('/api/oauth/approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        redirect_uri: redirectUri,
        code_challenge: codeChallenge,
        code_challenge_method: codeChallengeMethod,
        state,
        scope,
        resource,
        client_label: friendlyClient,
        auth_mode: mode,
        email,
        password,
        personal_key: personalKey,
      }),
    });

    const json = await res.json();
    if (!res.ok) {
      setError(json.error || 'Otorisasi gagal.');
      setSubmitting(false);
      return;
    }

    window.location.href = json.redirect_url;
  }

  function handleDeny() {
    if (!redirectUri) return;
    try {
      const url = new URL(redirectUri);
      url.searchParams.set('error', 'access_denied');
      if (state) url.searchParams.set('state', state);
      window.location.href = url.toString();
    } catch {
      window.close();
    }
  }

  if (!clientId || !redirectUri) {
    return (
      <div className="min-h-screen bg-[#F4F7FA] flex items-center justify-center p-6">
        <div className="lms-card max-w-md w-full p-6 text-center space-y-2">
          <XCircle className="w-10 h-10 text-red-500 mx-auto" />
          <h1 className="text-base font-bold text-[#0F172A]">
            Permintaan OAuth Tidak Lengkap
          </h1>
          <p className="text-xs text-slate-500">
            Parameter <code>client_id</code> atau <code>redirect_uri</code> tidak ditemukan. Hubungkan dari menu Connectors di Gemini atau ChatGPT.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F7FA] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md lms-card overflow-hidden">
        {/* Top Navy Header */}
        <div className="bg-[#0D253F] text-white p-6">
          <div className="flex items-center gap-2.5 mb-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#14B8A6] to-[#0D9488] flex items-center justify-center">
              <Bot className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="text-sm font-bold leading-tight">Nexora LMS OAuth 2.1</p>
              <p className="text-[11px] text-teal-300">
                Otorisasi Remote MCP Connector
              </p>
            </div>
          </div>
          <h1 className="text-lg font-bold leading-snug">
            Izinkan <span className="text-[#5EEAD4]">{friendlyClient}</span> mengakses LMS Anda?
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            Klien AI ini meminta akses ke 10 tool MCP (daftar kelas, RPS, absensi, tugas &amp; rubrik, quiz, dan rekap nilai SIAKAD). Anda dapat mencabut akses kapan saja di menu <strong>AI MCP Server</strong>.
          </p>
        </div>

        <div className="p-6 space-y-5">
          {/* Scope Summary */}
          <div className="p-3.5 rounded-xl bg-[#F4F7FA] border border-[#E8EEF4] space-y-1.5 text-xs">
            <div className="flex items-center gap-2 text-[#0D253F] font-bold">
              <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
              <span>Izin yang Diminta ({scope})</span>
            </div>
            <ul className="text-[11.5px] text-slate-600 list-disc list-inside space-y-0.5 pl-1">
              <li>Membaca kelas, rekap nilai SIAKAD, absensi, dan tautan tugas Drive</li>
              <li>Membuat materi RPS, tugas/rubrik, quiz, dan menyimpan nilai AI Draft</li>
            </ul>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
              {error}
            </div>
          )}

          {checkingSession ? (
            <p className="text-xs text-slate-400 text-center py-4">
              Memeriksa sesi login Dosen...
            </p>
          ) : lecturerName ? (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2.5 text-xs text-emerald-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  Masuk sebagai Dosen: <strong>{lecturerName}</strong>
                </span>
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={handleDeny}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Tolak
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleApprove('session')}
                  className="flex-[2] py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0B7F75] text-white text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'Menghubungkan...' : `Izinkan ${friendlyClient}`}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Toggle: Dosen Login OR Personal MCP Key */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F4F7FA]">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('password');
                    setError(null);
                  }}
                  className={`py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    authTab === 'password'
                      ? 'bg-[#0D253F] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Login Akun Dosen
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('apikey');
                    setError(null);
                  }}
                  className={`py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    authTab === 'apikey'
                      ? 'bg-[#0D253F] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Personal MCP Key
                </button>
              </div>

              {authTab === 'password' ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleApprove('password');
                  }}
                  className="space-y-3"
                >
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Email Dosen
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Kata Sandi Dosen
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Masukkan kata sandi akun Dosen"
                        className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl"
                      />
                    </div>
                  </div>
                  <div className="flex gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={handleDeny}
                      className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      Tolak
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex-[2] py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0B7F75] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {submitting ? 'Memverifikasi...' : `Masuk & Izinkan ${friendlyClient}`}
                    </button>
                  </div>
                </form>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleApprove('apikey');
                  }}
                  className="space-y-3"
                >
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Personal MCP API Key (<code>lms_mcp_...</code>)
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        required
                        value={personalKey}
                        onChange={(e) => setPersonalKey(e.target.value)}
                        placeholder="lms_mcp_..."
                        className="w-full pl-9 pr-3 py-2 text-xs font-mono border border-slate-200 rounded-xl"
                      />
                    </div>
                  </div>
                  <div className="flex gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={handleDeny}
                      className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      Tolak
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex-[2] py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0B7F75] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {submitting ? 'Memverifikasi...' : `Izinkan ${friendlyClient}`}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function OAuthAuthorizePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F4F7FA] flex items-center justify-center text-xs text-slate-400">
          Memuat halaman otorisasi OAuth 2.1...
        </div>
      }
    >
      <OAuthAuthorizeContent />
    </Suspense>
  );
}
