'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { McpApiKey, McpAuditLog } from '@/types/lms';
import {
  Activity,
  Bot,
  CheckCircle2,
  Copy,
  KeyRound,
  Play,
  Plus,
  ShieldAlert,
  Terminal,
  Trash2,
} from 'lucide-react';

const MCP_TOOLS = [
  { name: 'list_classes', category: 'Read', desc: 'Daftar kelas aktif & jumlah mahasiswa' },
  { name: 'get_class_gradebook', category: 'Read', desc: 'Rekap nilai 6 komponen SIAKAD & huruf' },
  { name: 'get_attendance_summary', category: 'Read', desc: 'Rekap kehadiran H/I/S/A & partisipatif' },
  { name: 'list_submissions', category: 'Read', desc: 'Daftar pengumpulan tugas & tautan Drive' },
  { name: 'read_drive_submission', category: 'Drive AI', desc: 'Baca teks dokumen Google Drive + rubrik' },
  { name: 'create_material', category: 'Create', desc: 'Buat materi RPS dwibahasa (Draft/Published)' },
  { name: 'create_assignment_with_rubric', category: 'Create', desc: 'Buat tugas + kriteria rubrik & CPMK' },
  { name: 'create_quiz_with_questions', category: 'Create', desc: 'Buat quiz pilihan ganda & bank soal' },
  { name: 'grade_submission_by_rubric', category: 'Grading', desc: 'Simpan skor rubrik & umpan balik (ai_draft)' },
  { name: 'record_attendance', category: 'Attendance', desc: 'Catat absensi mahasiswa per pertemuan' },
];

export default function McpSettingsPage() {
  const supabase = createClient();

  const [keys, setKeys] = useState<McpApiKey[]>([]);
  const [logs, setLogs] = useState<McpAuditLog[]>([]);
  const [label, setLabel] = useState('Gemini & ChatGPT Assistant');
  const [creating, setCreating] = useState(false);
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<string | null>(null);
  const [origin, setOrigin] = useState('https://your-lms-domain.vercel.app');
  const [toast, setToast] = useState<string | null>(null);

  // Live MCP Tester
  const [testToken, setTestToken] = useState('');
  const [testResult, setTestResult] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }

  async function loadAll() {
    const [{ data: kData }, { data: lData }] = await Promise.all([
      supabase
        .from('mcp_api_keys')
        .select('id, lecturer_id, label, key_prefix, last_used_at, revoked_at, created_at')
        .order('created_at', { ascending: false }),
      supabase
        .from('mcp_audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(25),
    ]);
    setKeys((kData || []) as McpApiKey[]);
    setLogs((lData || []) as McpAuditLog[]);
  }

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setOrigin(window.location.origin);
    }
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCreateKey(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    const res = await fetch('/api/mcp-keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label }),
    });
    const json = await res.json();
    setCreating(false);

    if (!res.ok) {
      showToast(json.error || 'Gagal membuat API Key.');
      return;
    }

    setNewlyCreatedKey(json.raw_api_key);
    setTestToken(json.raw_api_key);
    setLabel('');
    showToast('Personal MCP API Key dibuat! Salin sekarang — hanya ditampilkan satu kali.');
    await loadAll();
  }

  async function handleRevoke(id: string) {
    await fetch(`/api/mcp-keys?id=${id}`, { method: 'DELETE' });
    showToast('MCP API Key berhasil dicabut (revoked).');
    await loadAll();
  }

  function copyText(text: string, msg: string) {
    navigator.clipboard.writeText(text);
    showToast(msg);
  }

  async function runLiveMcpTest() {
    if (!testToken.trim()) {
      showToast('Masukkan MCP API Key (lms_mcp_...) terlebih dahulu.');
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          Authorization: `Bearer ${testToken.trim()}`,
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: {
            name: 'list_classes',
            arguments: {},
          },
        }),
      });
      const text = await res.text();
      setTestResult(`HTTP ${res.status}\n${text}`);
      await loadAll();
    } catch (err) {
      setTestResult(`Error: ${err instanceof Error ? err.message : 'Unknown'}`);
    } finally {
      setTesting(false);
    }
  }

  const mcpEndpoint = `${origin}/api/mcp`;

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#0D253F] text-white px-4 py-3 rounded-xl shadow-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#5EEAD4]" />
          <span>{toast}</span>
        </div>
      )}

      <div>
        <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
          Remote MCP Server &amp; Personal API Keys
        </h1>
        <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
          Hubungkan Gemini atau ChatGPT secara native ke Personal LMS melalui Streamable HTTP (<code>/api/mcp</code>) dengan kunci API ber-hash SHA-256.
        </p>
      </div>

      {/* Newly Created Key Banner (Shown ONCE) */}
      {newlyCreatedKey && (
        <div className="lms-card p-5 border-2 border-[#0D9488] bg-teal-50/60 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0D253F]">
            <ShieldAlert className="w-4 h-4 text-[#0D9488]" />
            <span>Salin Personal MCP API Key Anda Sekarang (Hanya Ditampilkan Satu Kali)</span>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <code className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#0D253F] text-[#5EEAD4] font-mono text-xs break-all">
              {newlyCreatedKey}
            </code>
            <button
              type="button"
              onClick={() => copyText(newlyCreatedKey, 'MCP API Key disalin!')}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Salin Key</span>
            </button>
          </div>
        </div>
      )}

      {/* Top Grid: Key Generator + Remote MCP Connection Guide */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Create & List API Keys */}
        <div className="lms-card p-5 lg:col-span-6 space-y-4">
          <h2 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#0D9488]" />
            <span>Personal MCP API Keys (SHA-256)</span>
          </h2>

          <form onSubmit={handleCreateKey} className="flex gap-2">
            <input
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Nama kunci (misal: Gemini Desktop)"
              className="flex-1 px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#0D9488]"
            />
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0B7F75] text-white text-xs font-semibold cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{creating ? 'Membuat...' : 'Buat Key'}</span>
            </button>
          </form>

          <div className="space-y-2">
            {keys.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                Belum ada kunci API MCP. Buat satu untuk menghubungkan Gemini / ChatGPT.
              </p>
            ) : (
              keys.map((k) => (
                <div
                  key={k.id}
                  className="p-3 rounded-xl bg-[#F4F7FA] border border-[#E8EEF4] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-bold text-[#0F172A] truncate">
                        {k.label}
                      </p>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          k.revoked_at
                            ? 'bg-red-50 text-red-600'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {k.revoked_at ? 'Revoked' : 'Aktif'}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                      {k.key_prefix} &bull;{' '}
                      {k.last_used_at
                        ? `Terakhir dipakai ${new Date(k.last_used_at).toLocaleString('id-ID')}`
                        : 'Belum digunakan'}
                    </p>
                  </div>
                  {!k.revoked_at && (
                    <button
                      type="button"
                      onClick={() => handleRevoke(k.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Cabut</span>
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Gemini & ChatGPT Remote MCP Config + Live Tester */}
        <div className="lms-card p-5 lg:col-span-6 space-y-4">
          <h2 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
            <Bot className="w-4 h-4 text-[#0D9488]" />
            <span>Konfigurasi Klien AI (Gemini &amp; ChatGPT)</span>
          </h2>

          <div className="p-3.5 rounded-xl bg-[#0D253F] text-slate-100 font-mono text-[11px] space-y-1.5">
            <div className="flex items-center justify-between text-teal-300">
              <span>MCP Server URL (OAuth 2.1 + Streamable HTTP)</span>
              <button
                type="button"
                onClick={() => copyText(mcpEndpoint, 'URL Endpoint MCP disalin!')}
                className="text-xs underline cursor-pointer"
              >
                Salin URL
              </button>
            </div>
            <p className="text-white break-all">{mcpEndpoint}</p>
            <p className="text-slate-300 font-sans text-[11px] pt-1 leading-relaxed">
              <strong className="text-teal-300">Gemini / ChatGPT (OAuth 2.1 Otomatis):</strong>{' '}
              Tempel URL di atas, <strong>kosongkan</strong> Client ID &amp; Client Secret, lalu klik Next dan izinkan akses dengan akun Dosen atau Personal MCP Key.
            </p>
            <p className="text-slate-400 pt-1">Atau via Bearer Token langsung (CLI / Cursor):</p>
            <p className="text-teal-200">Authorization: Bearer lms_mcp_&lt;KUNCI_PRIBADI&gt;</p>
          </div>

          {/* Live MCP Tester */}
          <div className="pt-2 border-t border-slate-100 space-y-2.5">
            <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5 text-[#0D9488]" />
              <span>Uji Langsung Endpoint /api/mcp (Tool: list_classes)</span>
            </p>
            <div className="flex gap-2">
              <input
                type="password"
                value={testToken}
                onChange={(e) => setTestToken(e.target.value)}
                placeholder="Tempel lms_mcp_... di sini"
                className="flex-1 px-3 py-2 text-xs font-mono border border-slate-200 rounded-xl"
              />
              <button
                type="button"
                disabled={testing}
                onClick={runLiveMcpTest}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D253F] hover:bg-[#17395E] text-white text-xs font-semibold cursor-pointer shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{testing ? 'Menguji...' : 'Jalankan'}</span>
              </button>
            </div>
            {testResult && (
              <pre className="p-3 rounded-xl bg-slate-900 text-teal-200 text-[10.5px] font-mono overflow-x-auto max-h-44">
                {testResult}
              </pre>
            )}
          </div>
        </div>
      </div>

      {/* 10 MCP Tools Catalog */}
      <div className="lms-card p-5 space-y-3">
        <h2 className="text-sm font-bold text-[#0F172A]">
          10 MCP Tools Tersedia untuk Gemini &amp; ChatGPT
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {MCP_TOOLS.map((t) => (
            <div
              key={t.name}
              className="p-3.5 rounded-xl bg-[#F4F7FA] border border-[#E8EEF4]"
            >
              <span className="inline-block px-2 py-0.5 rounded-md bg-teal-50 text-[#0D9488] text-[10px] font-bold mb-1.5">
                {t.category}
              </span>
              <p className="text-xs font-mono font-bold text-[#0D253F] break-words">
                {t.name}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 leading-snug">{t.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Audit Logs */}
      <div className="lms-card p-5 space-y-3">
        <h2 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
          <Activity className="w-4 h-4 text-[#0D9488]" />
          <span>Log Audit Perintah AI MCP ({logs.length})</span>
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-[#F4F7FA] text-slate-500 text-left">
                <th className="py-2.5 px-3 rounded-l-xl font-bold">Waktu</th>
                <th className="py-2.5 px-3 font-bold">Nama Tool MCP</th>
                <th className="py-2.5 px-3 font-bold">Ringkasan Argumen</th>
                <th className="py-2.5 px-3 rounded-r-xl font-bold text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/60">
                  <td className="py-2 px-3 text-slate-500 whitespace-nowrap">
                    {new Date(log.created_at).toLocaleString('id-ID')}
                  </td>
                  <td className="py-2 px-3 font-mono font-bold text-[#0D253F]">
                    {log.tool_name}
                  </td>
                  <td className="py-2 px-3 font-mono text-[11px] text-slate-600 max-w-md truncate">
                    {log.arguments_summary}
                  </td>
                  <td className="py-2 px-3 text-center">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        log.status === 'success'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {log.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
