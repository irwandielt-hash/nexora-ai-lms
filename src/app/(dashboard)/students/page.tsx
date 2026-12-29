'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { ClassEnrollment, CourseClass } from '@/types/lms';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Search,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';

interface GeneratedCredential {
  student_id: string;
  full_name: string;
  nim: string;
  idkrs: string;
  email: string;
  initial_password: string;
  created_new: boolean;
}

export default function StudentsPage() {
  const supabase = createClient();

  const [classes, setClasses] = useState<CourseClass[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [enrollments, setEnrollments] = useState<ClassEnrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Manual add form
  const [manualForm, setManualForm] = useState({
    full_name: '',
    nim: '',
    idkrs: '',
    email: '',
    password: '',
    must_change_password: true,
  });
  const [submitting, setSubmitting] = useState(false);

  // Bulk Excel/SIAKAD import
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);

  // Generated credentials (temporary for CSV download)
  const [credentials, setCredentials] = useState<GeneratedCredential[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadClassesAndStudents(targetClassId?: string) {
    setLoading(true);
    const { data: clsData } = await supabase
      .from('classes')
      .select('*')
      .order('course_code');

    const clsList = (clsData || []) as CourseClass[];
    setClasses(clsList);

    const activeId = targetClassId || selectedClassId || clsList[0]?.id || '';
    setSelectedClassId(activeId);

    if (activeId) {
      const { data: enrData } = await supabase
        .from('class_enrollments')
        .select('*, profiles(id, full_name, nim, email, must_change_password, role)')
        .eq('class_id', activeId)
        .order('enrolled_at', { ascending: false });
      setEnrollments((enrData || []) as unknown as ClassEnrollment[]);
    }
    setLoading(false);
  }

  useEffect(() => {
    loadClassesAndStudents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleManualAdd(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setMessage(null);

    const res = await fetch('/api/students', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...manualForm,
        class_id: selectedClassId || null,
      }),
    });

    const json = await res.json();
    if (!res.ok) {
      setError(json.error || 'Gagal membuat akun mahasiswa.');
      setSubmitting(false);
      return;
    }

    setCredentials((prev) => [json.credential, ...prev]);
    setMessage(`Akun mahasiswa "${json.credential.full_name}" berhasil dibuat & didaftarkan.`);
    setManualForm({
      full_name: '',
      nim: '',
      idkrs: '',
      email: '',
      password: '',
      must_change_password: true,
    });
    setSubmitting(false);
    await loadClassesAndStudents(selectedClassId);
  }

  async function handleBulkImport(e: React.FormEvent) {
    e.preventDefault();
    if (!importFile) return;
    setImporting(true);
    setError(null);
    setMessage(null);

    const fd = new FormData();
    fd.append('file', importFile);
    if (selectedClassId) fd.append('class_id', selectedClassId);
    fd.append('must_change_password', 'true');

    const res = await fetch('/api/students', {
      method: 'POST',
      body: fd,
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || 'Gagal memproses file impor.');
      setImporting(false);
      return;
    }

    setCredentials((prev) => [...(json.credentials || []), ...prev]);
    setMessage(
      `Impor selesai: ${json.imported_count} mahasiswa diproses (${json.error_count} error). File diproses di memori & tidak disimpan ke storage.`
    );
    setImportFile(null);
    setImporting(false);
    await loadClassesAndStudents(selectedClassId);
  }

  function downloadCredentialsCsv() {
    if (!credentials.length) return;
    const header = 'NIM,Nama Lengkap,idkrs,Email,Kata Sandi Awal\n';
    const body = credentials
      .map(
        (c) =>
          `"${c.nim}","${c.full_name}","${c.idkrs}","${c.email}","${c.initial_password}"`
      )
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kredensial_mahasiswa_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const filtered = enrollments.filter((e) => {
    const q = search.toLowerCase();
    return (
      (e.profiles?.full_name || '').toLowerCase().includes(q) ||
      (e.profiles?.nim || '').toLowerCase().includes(q) ||
      (e.idkrs || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
            Manajemen Akun Mahasiswa
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
            Buat akun mahasiswa secara manual atau impor massal langsung dari template Excel / file SIAKAD (membaca NIM, Nama, &amp; idkrs).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedClassId}
            onChange={(e) => {
              setSelectedClassId(e.target.value);
              loadClassesAndStudents(e.target.value);
            }}
            className="px-3.5 py-2.5 text-xs font-semibold bg-white border border-[#E8EEF4] rounded-xl focus:outline-none focus:border-[#0D9488]"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.course_code} — {c.name} (Kelas {c.class_group})
              </option>
            ))}
          </select>
        </div>
      </div>

      {message && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
          {error}
        </div>
      )}

      {/* Top Two-Column Forms: Manual Input + Bulk Excel/SIAKAD Import */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Manual Student Form */}
        <div className="lms-card p-5 lg:col-span-7">
          <h2 className="text-sm font-bold text-[#0F172A] mb-3.5 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-[#0D9488]" />
            <span>Tambah Akun Mahasiswa Manual</span>
          </h2>
          <form onSubmit={handleManualAdd} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Nama Lengkap *
              </label>
              <input
                required
                value={manualForm.full_name}
                onChange={(e) =>
                  setManualForm({ ...manualForm, full_name: e.target.value })
                }
                placeholder="Nadia Kusuma Putri"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                NIM *
              </label>
              <input
                required
                value={manualForm.nim}
                onChange={(e) => setManualForm({ ...manualForm, nim: e.target.value })}
                placeholder="202401009"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                idkrs (ID KRS SIAKAD)
              </label>
              <input
                value={manualForm.idkrs}
                onChange={(e) => setManualForm({ ...manualForm, idkrs: e.target.value })}
                placeholder="KRS20261009"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Email (Opsional — otomatis dari NIM)
              </label>
              <input
                type="email"
                value={manualForm.email}
                onChange={(e) => setManualForm({ ...manualForm, email: e.target.value })}
                placeholder="202401009@nexoralms.edu"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Kata Sandi Awal (Opsional — otomatis Mhs@NIM)
              </label>
              <input
                value={manualForm.password}
                onChange={(e) =>
                  setManualForm({ ...manualForm, password: e.target.value })
                }
                placeholder="Biarkan kosong untuk otomatis"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div className="flex items-end pb-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={manualForm.must_change_password}
                  onChange={(e) =>
                    setManualForm({
                      ...manualForm,
                      must_change_password: e.target.checked,
                    })
                  }
                  className="rounded border-slate-300 text-[#0D9488]"
                />
                <span>Wajib ganti sandi saat login pertama</span>
              </label>
            </div>
            <div className="sm:col-span-2 flex justify-end pt-1">
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0B7F75] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Membuat Akun...' : 'Buat Akun & Daftarkan ke Kelas'}
              </button>
            </div>
          </form>
        </div>

        {/* Bulk Excel / SIAKAD Import */}
        <div className="lms-card p-5 lg:col-span-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-bold text-[#0F172A] mb-2 flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[#3B82C4]" />
              <span>Impor Massal Excel / File SIAKAD</span>
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed mb-4">
              Unggah template <code>.xlsx</code> / <code>.csv</code> atau langsung unggah file mentah <strong>SIAKAD</strong> (otomatis membaca kolom <code>NIM</code>, <code>Nama Mahasiswa</code>, dan <code>idkrs</code> dari sheet <code>Daftar-Nilai</code> di memori server).
            </p>

            <form onSubmit={handleBulkImport} className="space-y-3">
              <label className="block border-2 border-dashed border-slate-200 hover:border-[#0D9488] rounded-xl p-5 text-center cursor-pointer transition bg-[#F4F7FA]">
                <Upload className="w-6 h-6 text-[#0D9488] mx-auto mb-1.5" />
                <p className="text-xs font-semibold text-slate-700">
                  {importFile ? importFile.name : 'Pilih file .xlsx atau .csv SIAKAD'}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Diproses langsung di RAM (Zero Storage)
                </p>
                <input
                  type="file"
                  accept=".xlsx,.csv"
                  className="hidden"
                  onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                />
              </label>

              <div className="flex items-center justify-between gap-2">
                <a
                  href="/api/students/template"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3B82C4] hover:underline"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh Template (.xlsx)</span>
                </a>
                <button
                  type="submit"
                  disabled={!importFile || importing}
                  className="px-4 py-2 rounded-xl bg-[#0D253F] hover:bg-[#153558] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {importing ? 'Mengimpor...' : 'Proses Impor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Temporary Credentials Download Panel */}
      {credentials.length > 0 && (
        <div className="lms-card p-5 border-teal-200 bg-teal-50/40 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#0D253F]">
                Kredensial Mahasiswa Baru ({credentials.length})
              </h3>
              <p className="text-xs text-slate-600">
                Unduh file CSV sementara ini untuk dibagikan ke mahasiswa. Kata sandi awal tidak disimpan dalam teks biasa.
              </p>
            </div>
            <button
              type="button"
              onClick={downloadCredentialsCsv}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh CSV Kredensial</span>
            </button>
          </div>
          <div className="overflow-x-auto bg-white rounded-xl border border-teal-100">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 text-left text-slate-500">
                  <th className="py-2 px-3">NIM</th>
                  <th className="py-2 px-3">Nama</th>
                  <th className="py-2 px-3">idkrs</th>
                  <th className="py-2 px-3">Email</th>
                  <th className="py-2 px-3">Sandi Awal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {credentials.map((c, idx) => (
                  <tr key={idx}>
                    <td className="py-2 px-3 font-mono">{c.nim}</td>
                    <td className="py-2 px-3 font-semibold">{c.full_name}</td>
                    <td className="py-2 px-3 font-mono text-slate-500">{c.idkrs}</td>
                    <td className="py-2 px-3">{c.email}</td>
                    <td className="py-2 px-3 font-mono font-bold text-[#0D9488]">
                      {c.initial_password}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Enrolled Students Table */}
      <div className="lms-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
            <Users className="w-4 h-4 text-[#0D9488]" />
            <span>Daftar Mahasiswa Terdaftar ({filtered.length})</span>
          </h2>
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari NIM, nama, atau idkrs..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-[#F4F7FA] border border-[#E8EEF4] rounded-xl focus:outline-none focus:border-[#0D9488]"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-[#F4F7FA] text-slate-500 text-left">
                <th className="py-2.5 px-4 rounded-l-xl font-bold">No</th>
                <th className="py-2.5 px-4 font-bold">NIM</th>
                <th className="py-2.5 px-4 font-bold">Nama Mahasiswa</th>
                <th className="py-2.5 px-4 font-bold">idkrs SIAKAD</th>
                <th className="py-2.5 px-4 font-bold">Email</th>
                <th className="py-2.5 px-4 rounded-r-xl font-bold">Status Akun</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Memuat data mahasiswa...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Belum ada mahasiswa terdaftar pada kelas ini.
                  </td>
                </tr>
              ) : (
                filtered.map((enr, idx) => (
                  <tr key={enr.id} className="hover:bg-slate-50/60">
                    <td className="py-2.5 px-4 text-slate-400">{idx + 1}</td>
                    <td className="py-2.5 px-4 font-mono font-semibold text-[#0D253F]">
                      {enr.profiles?.nim || '-'}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-slate-800">
                      {enr.profiles?.full_name || 'Mahasiswa'}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-600">
                      {enr.idkrs || '-'}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500">
                      {enr.profiles?.email || '-'}
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                          enr.profiles?.must_change_password
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {enr.profiles?.must_change_password
                          ? 'Belum Ganti Sandi'
                          : 'Aktif'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
