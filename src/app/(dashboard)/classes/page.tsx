'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { CourseClass, Profile } from '@/types/lms';
import {
  ArrowRight,
  BookOpen,
  Building2,
  Calendar,
  FolderOpen,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';

interface ClassWithStats extends CourseClass {
  student_count: number;
  material_count: number;
}

function ClassesPageContent() {
  const supabase = createClient();
  const searchParams = useSearchParams();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [classes, setClasses] = useState<ClassWithStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    course_code: '',
    name: '',
    class_group: 'A',
    study_program: 'Teknik Informatika',
    faculty: 'Fakultas Teknik',
    semester: '20261',
    lecturer_display_name: '',
  });

  async function loadData() {
    setLoading(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const [{ data: prof }, { data: clsData }, { data: enrData }, { data: matData }] =
      await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).single(),
        supabase.from('classes').select('*').order('semester', { ascending: false }),
        supabase.from('class_enrollments').select('class_id'),
        supabase.from('materials').select('class_id'),
      ]);

    const p = prof as Profile;
    setProfile(p);
    setForm((prev) => ({
      ...prev,
      lecturer_display_name: prev.lecturer_display_name || p?.full_name || '',
    }));

    const enrCount = new Map<string, number>();
    (enrData || []).forEach((e: { class_id: string }) => {
      enrCount.set(e.class_id, (enrCount.get(e.class_id) || 0) + 1);
    });

    const matCount = new Map<string, number>();
    (matData || []).forEach((m: { class_id: string }) => {
      matCount.set(m.class_id, (matCount.get(m.class_id) || 0) + 1);
    });

    setClasses(
      ((clsData || []) as CourseClass[]).map((c) => ({
        ...c,
        student_count: enrCount.get(c.id) || 0,
        material_count: matCount.get(c.id) || 0,
      }))
    );
    setLoading(false);
  }

  useEffect(() => {
    loadData();
    if (searchParams.get('new') === '1') {
      setModalOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCreateClass(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setError(null);

    const { error: insErr } = await supabase.from('classes').insert({
      lecturer_id: profile.id,
      course_code: form.course_code.trim().toUpperCase(),
      name: form.name.trim(),
      class_group: form.class_group.trim().toUpperCase() || 'A',
      study_program: form.study_program.trim(),
      faculty: form.faculty.trim(),
      semester: form.semester.trim(),
      lecturer_display_name: form.lecturer_display_name.trim() || profile.full_name,
    });

    if (insErr) {
      setError(insErr.message);
      setSaving(false);
      return;
    }

    setSaving(false);
    setModalOpen(false);
    setForm({
      course_code: '',
      name: '',
      class_group: 'A',
      study_program: 'Teknik Informatika',
      faculty: 'Fakultas Teknik',
      semester: '20261',
      lecturer_display_name: profile.full_name,
    });
    await loadData();
  }

  const isLecturer = profile?.role === 'lecturer';
  const filtered = classes.filter(
    (c) =>
      c.name.toLowerCase().includes(query.toLowerCase()) ||
      c.course_code.toLowerCase().includes(query.toLowerCase()) ||
      c.study_program.toLowerCase().includes(query.toLowerCase())
  );

  const badgeColors = ['#0D9488', '#3B82C4', '#1B3A5C', '#F05A3F'];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
            Kelas &amp; RPS Dwibahasa
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
            Kelola metadata kelas sinkron SIAKAD, materi pertemuan 1–16 (ID &amp; EN), bobot 6 komponen, dan CPMK.
          </p>
        </div>

        {isLecturer && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0B7F75] text-white text-xs font-semibold shadow-sm transition cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Kelas Baru</span>
          </button>
        )}
      </div>

      {/* Search Bar */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari kode MK, nama mata kuliah, atau prodi..."
          className="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm bg-white border border-[#E8EEF4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
        />
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="lms-card p-6 h-52 animate-pulse bg-slate-100/80" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="lms-card p-12 text-center">
          <FolderOpen className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-bold text-slate-700">Belum ada kelas ditemukan</p>
          <p className="text-xs text-slate-400 mt-1">
            {isLecturer
              ? 'Klik "Tambah Kelas Baru" untuk membuat kelas dengan 6 komponen penilaian SIAKAD otomatis.'
              : 'Anda belum terdaftar pada kelas mana pun.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((cls, idx) => {
            const color = badgeColors[idx % badgeColors.length];
            const rpsPct = Math.min(100, Math.round((cls.material_count / 16) * 100));
            return (
              <Link
                key={cls.id}
                href={`/classes/${cls.id}`}
                className="lms-card lms-card-hover p-5 flex flex-col justify-between group"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="w-10 h-10 rounded-xl text-white font-bold text-xs flex items-center justify-center shrink-0"
                        style={{ backgroundColor: color }}
                      >
                        {cls.course_code.slice(0, 6)}
                      </div>
                      <div>
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-slate-100 text-slate-600">
                          Kelas {cls.class_group} &bull; Sem {cls.semester}
                        </span>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-[#0D9488] group-hover:translate-x-0.5 transition" />
                  </div>

                  <h2 className="text-base font-bold text-[#0F172A] group-hover:text-[#0D9488] transition leading-snug">
                    {cls.name}
                  </h2>

                  <div className="mt-2.5 space-y-1 text-xs text-slate-500">
                    <p className="flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">
                        {cls.study_program} — {cls.faculty}
                      </span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{cls.lecturer_display_name}</span>
                    </p>
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500 flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-[#0D9488]" />
                      RPS Dwibahasa: <strong>{cls.material_count}/16</strong>
                    </span>
                    <span className="text-slate-500 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-[#3B82C4]" />
                      <strong>{cls.student_count}</strong> Mhs
                    </span>
                  </div>
                  <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${rpsPct}%`, backgroundColor: color }}
                    />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Create Class Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E8EEF4] shadow-2xl w-full max-w-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Tambah Kelas Baru (Sinkron SIAKAD)
                </h2>
                <p className="text-xs text-slate-500">
                  6 komponen penilaian SIAKAD (total 100%) dan skala nilai 10 tingkat otomatis disiapkan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="mb-3 p-3 rounded-xl bg-red-50 text-red-700 text-xs">
                {error}
              </div>
            )}

            <form onSubmit={handleCreateClass} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Kode MK *
                  </label>
                  <input
                    required
                    value={form.course_code}
                    onChange={(e) => setForm({ ...form, course_code: e.target.value })}
                    placeholder="TIF402"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#0D9488]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Nama Mata Kuliah *
                  </label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Kecerdasan Buatan Terapan"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#0D9488]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Nama Kelas *
                  </label>
                  <input
                    required
                    value={form.class_group}
                    onChange={(e) => setForm({ ...form, class_group: e.target.value })}
                    placeholder="A"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#0D9488]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Kode Semester (5 Digit) *
                  </label>
                  <input
                    required
                    value={form.semester}
                    onChange={(e) => setForm({ ...form, semester: e.target.value })}
                    placeholder="20261"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#0D9488]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Program Studi
                  </label>
                  <input
                    value={form.study_program}
                    onChange={(e) => setForm({ ...form, study_program: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#0D9488]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Fakultas
                  </label>
                  <input
                    value={form.faculty}
                    onChange={(e) => setForm({ ...form, faculty: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#0D9488]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Nama Dosen (Header SIAKAD)
                </label>
                <input
                  value={form.lecturer_display_name}
                  onChange={(e) =>
                    setForm({ ...form, lecturer_display_name: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#0D9488]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#0D9488] hover:bg-[#0B7F75] rounded-xl disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Kelas'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ClassesPage() {
  return (
    <Suspense fallback={<div className="lms-card p-10 text-center text-xs text-slate-400">Memuat daftar kelas...</div>}>
      <ClassesPageContent />
    </Suspense>
  );
}
