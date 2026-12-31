'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { useCurrentProfile } from '@/components/layout/ProfileContext';
import {
  CourseClass,
  DEFAULT_GRADE_SCALE,
  DriveLinkItem,
  GradeCategory,
  GradeScaleItem,
  LearningOutcome,
  Material,
} from '@/types/lms';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  Link2,
  Pencil,
  Plus,
  Save,
  Sliders,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import RpsDescriptionView from '@/components/classes/RpsDescriptionView';

type TabKey = 'rps' | 'components' | 'scale' | 'cpmk';

interface EditMaterialForm {
  meeting_number: number;
  title_id: string;
  title_en: string;
  description: string;
  status: 'draft' | 'published';
  drive_links: DriveLinkItem[];
}

export default function ClassDetailPage() {
  const params = useParams();
  const classId = String(params.id);
  const supabase = createClient();
  const profile = useCurrentProfile();

  const [cls, setCls] = useState<CourseClass | null>(null);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [categories, setCategories] = useState<GradeCategory[]>([]);
  const [outcomes, setOutcomes] = useState<LearningOutcome[]>([]);
  const [scale, setScale] = useState<GradeScaleItem[]>(DEFAULT_GRADE_SCALE);
  const [activeTab, setActiveTab] = useState<TabKey>('rps');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Inline Edit Material State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editForm, setEditForm] = useState<EditMaterialForm>({
    meeting_number: 1,
    title_id: '',
    title_en: '',
    description: '',
    status: 'published',
    drive_links: [],
  });

  // New material form
  const [newMat, setNewMat] = useState({
    meeting_number: 1,
    title_id: '',
    title_en: '',
    description: '',
    drive_title: '',
    drive_url: '',
    status: 'published' as 'draft' | 'published',
  });

  // New CPMK form
  const [newCpmk, setNewCpmk] = useState({ code: '', description: '' });

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }

  async function loadAll(silent = false) {
    if (!silent) setLoading(true);

    const [{ data: cData }, { data: mData }, { data: catData }, { data: loData }] =
      await Promise.all([
        supabase.from('classes').select('*').eq('id', classId).single(),
        supabase
          .from('materials')
          .select('*')
          .eq('class_id', classId)
          .order('meeting_number', { ascending: true }),
        supabase
          .from('grade_categories')
          .select('*')
          .eq('class_id', classId)
          .order('sort_order', { ascending: true }),
        supabase
          .from('learning_outcomes')
          .select('*')
          .eq('class_id', classId)
          .order('code', { ascending: true }),
      ]);

    const course = cData as CourseClass;
    setCls(course);
    setMaterials((mData || []) as Material[]);
    setCategories((catData || []) as GradeCategory[]);
    setOutcomes((loData || []) as LearningOutcome[]);
    setScale(
      course?.grade_scale_json?.length ? course.grade_scale_json : DEFAULT_GRADE_SCALE
    );
    setNewMat((prev) => ({
      ...prev,
      meeting_number: Math.min(16, (mData?.length || 0) + 1),
    }));
    setLoading(false);
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId]);

  const isLecturer = profile?.role === 'lecturer';

  async function handleAddMaterial(e: React.FormEvent) {
    e.preventDefault();
    const links: DriveLinkItem[] = newMat.drive_url.trim()
      ? [
          {
            title: newMat.drive_title.trim() || newMat.title_id,
            url: newMat.drive_url.trim(),
            type: 'drive',
          },
        ]
      : [];

    const { error } = await supabase.from('materials').insert({
      class_id: classId,
      meeting_number: Number(newMat.meeting_number),
      title_id: newMat.title_id.trim(),
      title_en: newMat.title_en.trim(),
      description: newMat.description.trim(),
      drive_links_json: links,
      status: newMat.status,
    });

    if (error) {
      showToast(`Gagal menyimpan: ${error.message}`);
      return;
    }

    setNewMat({
      meeting_number: Math.min(16, Number(newMat.meeting_number) + 1),
      title_id: '',
      title_en: '',
      description: '',
      drive_title: '',
      drive_url: '',
      status: 'published',
    });
    showToast('Materi & RPS dwibahasa berhasil ditambahkan!');
    await loadAll(true);
  }

  function startEditMaterial(mat: Material) {
    setEditingId(mat.id);
    setEditForm({
      meeting_number: mat.meeting_number,
      title_id: mat.title_id || '',
      title_en: mat.title_en || '',
      description: mat.description || '',
      status: mat.status,
      drive_links: Array.isArray(mat.drive_links_json)
        ? mat.drive_links_json.map((l) => ({
            title: l.title || '',
            url: l.url || '',
            type: l.type || 'drive',
          }))
        : [],
    });
  }

  function cancelEditMaterial() {
    setEditingId(null);
  }

  async function handleUpdateMaterial(e: React.FormEvent, matId: string) {
    e.preventDefault();
    setEditSaving(true);

    const cleanedLinks = editForm.drive_links
      .filter((l) => l.url.trim().length > 0)
      .map((l) => ({
        title: l.title.trim() || editForm.title_id.trim() || 'Tautan Drive',
        url: l.url.trim(),
        type: l.type || 'drive',
      }));

    const payload = {
      meeting_number: Number(editForm.meeting_number),
      title_id: editForm.title_id.trim(),
      title_en: editForm.title_en.trim(),
      description: editForm.description.trim(),
      status: editForm.status,
      drive_links_json: cleanedLinks,
    };

    const { error } = await supabase
      .from('materials')
      .update(payload)
      .eq('id', matId);

    setEditSaving(false);
    if (error) {
      showToast(`Gagal memperbarui materi: ${error.message}`);
      return;
    }

    // Optimistic update + keep sorted by meeting_number
    setMaterials((prev) =>
      prev
        .map((m) => (m.id === matId ? { ...m, ...payload } : m))
        .sort((a, b) => a.meeting_number - b.meeting_number)
    );
    setEditingId(null);
    showToast(`RPS & Materi Pertemuan ${payload.meeting_number} berhasil diperbarui!`);
  }

  async function toggleMaterialStatus(mat: Material) {
    const next = mat.status === 'published' ? 'draft' : 'published';
    // Optimistic instant update
    setMaterials((prev) =>
      prev.map((m) => (m.id === mat.id ? { ...m, status: next } : m))
    );
    await supabase.from('materials').update({ status: next }).eq('id', mat.id);
    showToast(`Status materi diubah ke ${next === 'published' ? 'Published' : 'Draft'}.`);
  }

  async function deleteMaterial(id: string) {
    // Optimistic instant removal
    setMaterials((prev) => prev.filter((m) => m.id !== id));
    if (editingId === id) setEditingId(null);
    await supabase.from('materials').delete().eq('id', id);
    showToast('Materi berhasil dihapus.');
  }

  const totalWeight = categories.reduce(
    (acc, c) => acc + Number(c.weight_percent || 0),
    0
  );

  async function handleSaveCategories() {
    if (Math.abs(totalWeight - 100) > 0.01) {
      showToast('Total bobot 6 komponen SIAKAD wajib tepat 100,00%!');
      return;
    }

    for (const cat of categories) {
      await supabase
        .from('grade_categories')
        .update({
          weight_percent: Number(cat.weight_percent),
          description_id: cat.description_id,
          description_en: cat.description_en,
          project_drive_url: cat.project_drive_url || null,
        })
        .eq('id', cat.id);
    }
    showToast('Bobot 6 komponen SIAKAD & deskripsi dwibahasa disimpan!');
    await loadAll();
  }

  async function handleSaveScale() {
    if (!cls) return;
    await supabase
      .from('classes')
      .update({ grade_scale_json: scale })
      .eq('id', cls.id);
    showToast('Skala nilai 10 tingkat (T–A) berhasil diperbarui!');
    await loadAll();
  }

  async function handleAddCpmk(e: React.FormEvent) {
    e.preventDefault();
    if (!newCpmk.code.trim() || !newCpmk.description.trim()) return;
    await supabase.from('learning_outcomes').insert({
      class_id: classId,
      code: newCpmk.code.trim().toUpperCase(),
      description: newCpmk.description.trim(),
    });
    setNewCpmk({ code: '', description: '' });
    showToast('CPMK / Sub-CPMK berhasil ditambahkan.');
    await loadAll();
  }

  async function handleDeleteCpmk(id: string) {
    await supabase.from('learning_outcomes').delete().eq('id', id);
    await loadAll();
  }

  if (loading || !cls) {
    return (
      <div className="space-y-4">
        <div className="h-24 lms-card animate-pulse bg-slate-100" />
        <div className="h-96 lms-card animate-pulse bg-slate-100" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#0D253F] text-white px-4 py-3 rounded-xl shadow-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#5EEAD4]" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="lms-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <Link
            href="/classes"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0D9488] mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Daftar Kelas</span>
          </Link>
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="px-2.5 py-1 rounded-lg bg-[#0D253F] text-white text-xs font-bold">
              {cls.course_code}
            </span>
            <h1 className="text-xl font-bold text-[#0F172A]">{cls.name}</h1>
            <span className="px-2.5 py-0.5 rounded-full bg-teal-50 text-[#0D9488] text-xs font-semibold">
              Kelas {cls.class_group} &bull; Sem {cls.semester}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1.5">
            {cls.study_program} — {cls.faculty} &bull; Dosen: {cls.lecturer_display_name}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <a
            href={`/api/export/siakad?classId=${cls.id}`}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0B7F75] text-white text-xs font-semibold shadow-sm transition"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Ekspor SIAKAD 4 Sheet (.xlsx)</span>
          </a>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { key: 'rps' as TabKey, label: `RPS & Materi (${materials.length}/16)`, icon: BookOpen },
          { key: 'components' as TabKey, label: 'Bobot 6 Komponen SIAKAD', icon: Sliders },
          { key: 'scale' as TabKey, label: 'Skala Nilai (T–A)', icon: Globe },
          { key: 'cpmk' as TabKey, label: `CPMK / Sub-CPMK (${outcomes.length})`, icon: Target },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#0D253F] text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-[#E8EEF4] hover:border-[#0D9488]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Bilingual RPS & Materials */}
      {activeTab === 'rps' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {isLecturer && (
            <div className="lms-card p-5 lg:col-span-4 h-fit">
              <h2 className="text-sm font-bold text-[#0F172A] mb-3 flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#0D9488]" />
                <span>Tambah Materi Pertemuan (RPS)</span>
              </h2>
              <form onSubmit={handleAddMaterial} className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Pertemuan (1–16)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={16}
                      required
                      value={newMat.meeting_number}
                      onChange={(e) =>
                        setNewMat({ ...newMat, meeting_number: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Status Publikasi
                    </label>
                    <select
                      value={newMat.status}
                      onChange={(e) =>
                        setNewMat({
                          ...newMat,
                          status: e.target.value as 'draft' | 'published',
                        })
                      }
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                    >
                      <option value="published">Published</option>
                      <option value="draft">Draft (Tinjau Dulu)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Materi Indonesia (Sheet RPS) *
                  </label>
                  <input
                    required
                    value={newMat.title_id}
                    onChange={(e) => setNewMat({ ...newMat, title_id: e.target.value })}
                    placeholder="Contoh: Arsitektur Next.js App Router"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Materi Inggris (English Title)
                  </label>
                  <input
                    value={newMat.title_en}
                    onChange={(e) => setNewMat({ ...newMat, title_en: e.target.value })}
                    placeholder="Example: Next.js App Router Architecture"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Catatan Materi (Markdown)
                  </label>
                  <textarea
                    rows={3}
                    value={newMat.description}
                    onChange={(e) => setNewMat({ ...newMat, description: e.target.value })}
                    placeholder="Ringkasan capaian dan instruksi bacaan..."
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Tautan Google Drive (Zero-Blob)
                  </label>
                  <input
                    type="url"
                    value={newMat.drive_url}
                    onChange={(e) => setNewMat({ ...newMat, drive_url: e.target.value })}
                    placeholder="https://docs.google.com/presentation/d/..."
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0B7F75] text-white text-xs font-semibold cursor-pointer"
                >
                  Simpan Materi &amp; RPS
                </button>
              </form>
            </div>
          )}

          <div className={isLecturer ? 'lg:col-span-8 space-y-4' : 'lg:col-span-12 space-y-4'}>
            {materials.length === 0 ? (
              <div className="lms-card p-10 text-center text-xs text-slate-400">
                Belum ada materi RPS pada kelas ini.
              </div>
            ) : (
              materials.map((mat) => {
                const isEditing = editingId === mat.id;

                if (isEditing) {
                  return (
                    <div
                      key={mat.id}
                      className="lms-card p-5 border-2 border-[#0D9488] bg-white space-y-4"
                    >
                      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                        <div className="flex items-center gap-2">
                          <span className="w-8 h-8 rounded-lg bg-[#0D9488] text-white text-xs font-bold flex items-center justify-center">
                            P{editForm.meeting_number}
                          </span>
                          <div>
                            <h3 className="text-sm font-bold text-[#0F172A]">
                              Edit RPS &amp; Materi Pertemuan {editForm.meeting_number}
                            </h3>
                            <p className="text-[11px] text-slate-400">
                              Perubahan otomatis sinkron dengan ekspor sheet RPS SIAKAD.
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={cancelEditMaterial}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                          title="Batal edit"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <form
                        onSubmit={(e) => handleUpdateMaterial(e, mat.id)}
                        className="space-y-3.5"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Pertemuan (1–16)
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={16}
                              required
                              value={editForm.meeting_number}
                              onChange={(e) =>
                                setEditForm({
                                  ...editForm,
                                  meeting_number: Number(e.target.value),
                                })
                              }
                              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#0D9488]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Status Publikasi
                            </label>
                            <select
                              value={editForm.status}
                              onChange={(e) =>
                                setEditForm({
                                  ...editForm,
                                  status: e.target.value as 'draft' | 'published',
                                })
                              }
                              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-[#0D9488]"
                            >
                              <option value="published">Published</option>
                              <option value="draft">Draft (Tinjau Dulu)</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Materi Indonesia (Sheet RPS) *
                          </label>
                          <input
                            required
                            value={editForm.title_id}
                            onChange={(e) =>
                              setEditForm({ ...editForm, title_id: e.target.value })
                            }
                            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#0D9488]"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Materi Inggris (English Title)
                          </label>
                          <input
                            value={editForm.title_en}
                            onChange={(e) =>
                              setEditForm({ ...editForm, title_en: e.target.value })
                            }
                            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#0D9488]"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Catatan Materi / Rincian RPS (Markdown — pisahkan bagian dengan ###)
                          </label>
                          <textarea
                            rows={8}
                            value={editForm.description}
                            onChange={(e) =>
                              setEditForm({ ...editForm, description: e.target.value })
                            }
                            className="w-full px-3 py-2.5 text-xs font-mono leading-relaxed border border-slate-200 rounded-xl focus:outline-none focus:border-[#0D9488]"
                          />
                        </div>

                        {/* Multiple Google Drive Links Editor */}
                        <div className="space-y-2 pt-1">
                          <div className="flex items-center justify-between">
                            <label className="block text-[11px] font-semibold text-slate-700">
                              Tautan Google Drive (Zero-Blob)
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                setEditForm({
                                  ...editForm,
                                  drive_links: [
                                    ...editForm.drive_links,
                                    { title: '', url: '', type: 'drive' },
                                  ],
                                })
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D9488] hover:underline cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Tambah Tautan Drive</span>
                            </button>
                          </div>

                          {editForm.drive_links.length === 0 ? (
                            <p className="text-[11px] text-slate-400 italic">
                              Belum ada lampiran tautan Drive. Klik &quot;Tambah Tautan Drive&quot; untuk menambahkan.
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {editForm.drive_links.map((lnk, lIdx) => (
                                <div
                                  key={lIdx}
                                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                                >
                                  <input
                                    value={lnk.title}
                                    onChange={(e) => {
                                      const next = [...editForm.drive_links];
                                      next[lIdx] = { ...lnk, title: e.target.value };
                                      setEditForm({ ...editForm, drive_links: next });
                                    }}
                                    placeholder="Judul lampiran (misal: Slide P1)"
                                    className="sm:col-span-4 px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                                  />
                                  <input
                                    type="url"
                                    value={lnk.url}
                                    onChange={(e) => {
                                      const next = [...editForm.drive_links];
                                      next[lIdx] = { ...lnk, url: e.target.value };
                                      setEditForm({ ...editForm, drive_links: next });
                                    }}
                                    placeholder="https://docs.google.com/..."
                                    className="sm:col-span-7 px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditForm({
                                        ...editForm,
                                        drive_links: editForm.drive_links.filter(
                                          (_, i) => i !== lIdx
                                        ),
                                      })
                                    }
                                    className="sm:col-span-1 p-1.5 text-slate-400 hover:text-red-500 flex justify-center cursor-pointer"
                                    title="Hapus tautan"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={cancelEditMaterial}
                            className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                          >
                            Batal
                          </button>
                          <button
                            type="submit"
                            disabled={editSaving}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0B7F75] text-white text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-60"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>
                              {editSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
                            </span>
                          </button>
                        </div>
                      </form>
                    </div>
                  );
                }

                return (
                  <div key={mat.id} className="lms-card p-5 space-y-3.5">
                    {/* Row 1: Meeting Badge + Indonesian Title + Status + Lecturer Actions (Edit / Draft-Publish / Delete) */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-[#0D253F] text-white text-xs font-bold flex items-center justify-center shrink-0">
                          P{mat.meeting_number}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Materi Indonesia
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                mat.status === 'published'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-amber-50 text-amber-700'
                              }`}
                            >
                              {mat.status === 'published' ? 'Published' : 'Draft'}
                            </span>
                          </div>
                          <h3 className="text-sm font-bold text-[#0F172A] leading-snug">
                            {mat.title_id}
                          </h3>
                        </div>
                      </div>

                      {isLecturer && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditMaterial(mat)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-[#0D253F] hover:border-[#0D9488] hover:text-[#0D9488] cursor-pointer transition"
                            title="Edit RPS & Materi"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleMaterialStatus(mat)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-600 hover:border-[#0D9488] hover:text-[#0D9488] cursor-pointer transition"
                          >
                            {mat.status === 'published' ? 'Jadikan Draft' : 'Publikasikan'}
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteMaterial(mat.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer transition"
                            title="Hapus materi"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Row 2: Separate English Title Field */}
                    {mat.title_en && (
                      <div className="pt-2.5 border-t border-slate-100">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                          Materi Inggris (English Title)
                        </p>
                        <p className="text-xs font-medium italic text-[#0D9488]">
                          {mat.title_en}
                        </p>
                      </div>
                    )}

                    {/* Row 3: Separate Structured RPS & Notes Field */}
                    {mat.description && (
                      <div className="pt-2.5 border-t border-slate-100 space-y-1.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Rincian RPS &amp; Catatan Materi
                        </p>
                        <RpsDescriptionView description={mat.description} />
                      </div>
                    )}

                    {/* Row 4: Separate Google Drive Links Field */}
                    {Array.isArray(mat.drive_links_json) && mat.drive_links_json.length > 0 && (
                      <div className="pt-2.5 border-t border-slate-100 space-y-1.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Tautan Materi Google Drive
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {mat.drive_links_json.map((lnk, i) => (
                            <a
                              key={i}
                              href={lnk.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#F4F7FA] hover:bg-teal-50 border border-[#E8EEF4] text-[11px] font-semibold text-[#0D253F] hover:text-[#0D9488] transition"
                            >
                              <Link2 className="w-3 h-3 text-[#0D9488]" />
                              <span>{lnk.title || 'Buka Tautan Drive'}</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 2: 6 SIAKAD Grade Categories */}
      {activeTab === 'components' && (
        <div className="lms-card p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-[#0F172A]">
                6 Komponen Penilaian Baku SIAKAD
              </h2>
              <p className="text-xs text-slate-500">
                Total bobot wajib tepat <strong>100,00%</strong>. Deskripsi Indonesia &amp; Inggris otomatis diekspor ke sheet <code>Komponen</code>.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span
                className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                  Math.abs(totalWeight - 100) < 0.01
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-red-50 text-red-700'
                }`}
              >
                Total Bobot: {totalWeight.toFixed(2)}%
              </span>
              {isLecturer && (
                <button
                  type="button"
                  onClick={handleSaveCategories}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0B7F75] text-white text-xs font-semibold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Simpan Bobot</span>
                </button>
              )}
            </div>
          </div>

          <div className="space-y-3">
            {categories.map((cat, idx) => (
              <div
                key={cat.id}
                className="p-4 rounded-xl bg-[#F4F7FA] border border-[#E8EEF4] grid grid-cols-1 lg:grid-cols-12 gap-3 items-start"
              >
                <div className="lg:col-span-3">
                  <p className="text-xs font-bold text-[#0F172A]">
                    {idx + 1}. {cat.name}
                  </p>
                  <p className="text-[10.5px] font-mono text-slate-400 mt-0.5">
                    key: {cat.siakad_key}
                  </p>
                  <div className="mt-2 flex items-center gap-1.5">
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      max={100}
                      disabled={!isLecturer}
                      value={cat.weight_percent}
                      onChange={(e) => {
                        const next = [...categories];
                        next[idx] = { ...cat, weight_percent: Number(e.target.value) };
                        setCategories(next);
                      }}
                      className="w-24 px-2.5 py-1.5 text-xs font-bold bg-white border border-slate-200 rounded-lg text-right"
                    />
                    <span className="text-xs font-bold text-slate-600">%</span>
                  </div>
                </div>

                <div className="lg:col-span-4">
                  <label className="block text-[10.5px] font-semibold text-slate-500 mb-1">
                    Deskripsi Indonesia
                  </label>
                  <textarea
                    rows={2}
                    disabled={!isLecturer}
                    value={cat.description_id}
                    onChange={(e) => {
                      const next = [...categories];
                      next[idx] = { ...cat, description_id: e.target.value };
                      setCategories(next);
                    }}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                </div>

                <div className="lg:col-span-5 space-y-2">
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-500 mb-1">
                      Deskripsi Inggris (English)
                    </label>
                    <textarea
                      rows={2}
                      disabled={!isLecturer}
                      value={cat.description_en}
                      onChange={(e) => {
                        const next = [...categories];
                        next[idx] = { ...cat, description_en: e.target.value };
                        setCategories(next);
                      }}
                      className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                  {cat.siakad_key === 'project' && Number(cat.weight_percent) > 0 && (
                    <div>
                      <label className="block text-[10.5px] font-semibold text-[#0D9488] mb-1">
                        Tautan Google Drive RPS &amp; Hasil Proyek (Wajib SIAKAD bila bobot &gt; 0%)
                      </label>
                      <input
                        type="url"
                        disabled={!isLecturer}
                        value={cat.project_drive_url || ''}
                        onChange={(e) => {
                          const next = [...categories];
                          next[idx] = { ...cat, project_drive_url: e.target.value };
                          setCategories(next);
                        }}
                        placeholder="https://drive.google.com/drive/folders/..."
                        className="w-full px-3 py-1.5 text-xs bg-white border border-teal-200 rounded-lg"
                      />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: 10-Tier SIAKAD Grade Scale */}
      {activeTab === 'scale' && (
        <div className="lms-card p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-[#0F172A]">
                Konversi Skala Nilai 10 Tingkat (T – A)
              </h2>
              <p className="text-xs text-slate-500">
                Rentang nilai yang digunakan untuk sheet <code>Skala-Nilai</code> dan konversi otomatis Nilai Huruf.
              </p>
            </div>
            {isLecturer && (
              <button
                type="button"
                onClick={handleSaveScale}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0B7F75] text-white text-xs font-semibold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Simpan Skala</span>
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#F4F7FA] text-slate-600 text-left">
                  <th className="py-2.5 px-4 rounded-l-xl font-bold">No</th>
                  <th className="py-2.5 px-4 font-bold">Nilai Huruf</th>
                  <th className="py-2.5 px-4 font-bold">Batas Mulai</th>
                  <th className="py-2.5 px-4 rounded-r-xl font-bold">Batas Sampai</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scale.map((item, idx) => (
                  <tr key={item.letter}>
                    <td className="py-2 px-4 text-slate-500">{idx + 1}</td>
                    <td className="py-2 px-4 font-bold text-[#0D253F]">{item.letter}</td>
                    <td className="py-2 px-4">
                      <input
                        type="number"
                        step="0.01"
                        disabled={!isLecturer}
                        value={item.min}
                        onChange={(e) => {
                          const next = [...scale];
                          next[idx] = { ...item, min: Number(e.target.value) };
                          setScale(next);
                        }}
                        className="w-28 px-2.5 py-1 border border-slate-200 rounded-lg"
                      />
                    </td>
                    <td className="py-2 px-4">
                      <input
                        type="number"
                        step="0.01"
                        disabled={!isLecturer}
                        value={item.max}
                        onChange={(e) => {
                          const next = [...scale];
                          next[idx] = { ...item, max: Number(e.target.value) };
                          setScale(next);
                        }}
                        className="w-28 px-2.5 py-1 border border-slate-200 rounded-lg"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: CPMK / Sub-CPMK */}
      {activeTab === 'cpmk' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {isLecturer && (
            <div className="lms-card p-5 lg:col-span-4 h-fit">
              <h2 className="text-sm font-bold text-[#0F172A] mb-3">
                Tambah CPMK / Sub-CPMK
              </h2>
              <form onSubmit={handleAddCpmk} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Kode CPMK *
                  </label>
                  <input
                    required
                    value={newCpmk.code}
                    onChange={(e) => setNewCpmk({ ...newCpmk, code: e.target.value })}
                    placeholder="CPMK-4"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Deskripsi Capaian Pembelajaran *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={newCpmk.description}
                    onChange={(e) =>
                      setNewCpmk({ ...newCpmk, description: e.target.value })
                    }
                    placeholder="Mampu merancang dan mengevaluasi..."
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0B7F75] text-white text-xs font-semibold cursor-pointer"
                >
                  Simpan CPMK
                </button>
              </form>
            </div>
          )}

          <div className={isLecturer ? 'lg:col-span-8 space-y-3' : 'lg:col-span-12 space-y-3'}>
            {outcomes.length === 0 ? (
              <div className="lms-card p-10 text-center text-xs text-slate-400">
                Belum ada pemetaan CPMK / Sub-CPMK.
              </div>
            ) : (
              outcomes.map((lo) => (
                <div key={lo.id} className="lms-card p-4 flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-block px-2.5 py-0.5 rounded-lg bg-teal-50 text-[#0D9488] text-xs font-bold mb-1.5">
                      {lo.code}
                    </span>
                    <p className="text-xs sm:text-sm text-slate-700">{lo.description}</p>
                  </div>
                  {isLecturer && (
                    <button
                      type="button"
                      onClick={() => handleDeleteCpmk(lo.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
