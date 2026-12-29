'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
  Assignment,
  ClassEnrollment,
  CourseClass,
  GradeCategory,
  LearningOutcome,
  Profile,
  RubricCriterion,
  RubricTemplate,
  Submission,
  SubmissionRubricScore,
} from '@/types/lms';
import {
  AlertTriangle,
  BookMarked,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FileText,
  Link2,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';

interface DraftCriterion {
  title: string;
  description: string;
  max_points: number;
}

export default function AssignmentsPage() {
  const supabase = createClient();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [classes, setClasses] = useState<CourseClass[]>([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [categories, setCategories] = useState<GradeCategory[]>([]);
  const [outcomes, setOutcomes] = useState<LearningOutcome[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState('');
  const [criteria, setCriteria] = useState<RubricCriterion[]>([]);
  const [templates, setTemplates] = useState<RubricTemplate[]>([]);
  const [enrollments, setEnrollments] = useState<ClassEnrollment[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [rubricScores, setRubricScores] = useState<SubmissionRubricScore[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Create Assignment Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newAsgn, setNewAsgn] = useState({
    title: '',
    category_id: '',
    instructions: '',
    drive_attachment_url: '',
    due_date: '',
    max_score: 100,
    status: 'published' as 'draft' | 'published',
    outcome_ids: [] as string[],
    save_as_template: false,
    template_name: '',
  });
  const [newCriteria, setNewCriteria] = useState<DraftCriterion[]>([
    { title: 'Ketepatan Materi & Analisis', description: 'Kesesuaian jawaban dengan capaian pembelajaran.', max_points: 40 },
    { title: 'Kualitas Implementasi / Bukti', description: 'Kelengkapan implementasi atau studi kasus.', max_points: 35 },
    { title: 'Kerapian & Dokumentasi', description: 'Struktur penulisan dan referensi.', max_points: 25 },
  ]);

  // Lecturer Grading Drawer state
  const [gradingSubId, setGradingSubId] = useState<string | null>(null);
  const [gradeInputs, setGradeInputs] = useState<Record<string, { points: number; comment: string }>>({});
  const [gradeFeedback, setGradeFeedback] = useState('');
  const [manualScore, setManualScore] = useState<number>(0);
  const [savingGrade, setSavingGrade] = useState(false);

  // Student Submission state + 2-Layer Drive Validator
  const [driveUrl, setDriveUrl] = useState('');
  const [validatingDrive, setValidatingDrive] = useState(false);
  const [driveCheck, setDriveCheck] = useState<{
    validFormat: boolean;
    accessible: boolean;
    warning?: string;
    message: string;
  } | null>(null);
  const [submittingDrive, setSubmittingDrive] = useState(false);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }

  async function loadAll(targetClassId?: string, targetAsgnId?: string) {
    setLoading(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const [{ data: prof }, { data: clsData }, { data: tplData }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).single(),
      supabase.from('classes').select('*').order('course_code'),
      supabase.from('rubric_templates').select('*').order('created_at', { ascending: false }),
    ]);

    const p = prof as Profile;
    setProfile(p);
    const clsList = (clsData || []) as CourseClass[];
    setClasses(clsList);
    setTemplates((tplData || []) as RubricTemplate[]);

    const activeClsId = targetClassId || selectedClassId || clsList[0]?.id || '';
    setSelectedClassId(activeClsId);

    if (activeClsId) {
      const [{ data: catData }, { data: loData }, { data: asgnData }, { data: enrData }] =
        await Promise.all([
          supabase.from('grade_categories').select('*').eq('class_id', activeClsId).order('sort_order'),
          supabase.from('learning_outcomes').select('*').eq('class_id', activeClsId).order('code'),
          supabase.from('assignments').select('*').eq('class_id', activeClsId).order('created_at', { ascending: false }),
          supabase
            .from('class_enrollments')
            .select('*, profiles(id, full_name, nim, email, role)')
            .eq('class_id', activeClsId),
        ]);

      const catList = (catData || []) as GradeCategory[];
      const asgnList = (asgnData || []) as Assignment[];
      setCategories(catList);
      setOutcomes((loData || []) as LearningOutcome[]);
      setAssignments(asgnList);
      setEnrollments((enrData || []) as unknown as ClassEnrollment[]);

      const defaultCat = catList.find((c) => c.siakad_key === 'assignment') || catList[0];
      setNewAsgn((prev) => ({
        ...prev,
        category_id: prev.category_id || defaultCat?.id || '',
      }));

      const activeAsgn =
        targetAsgnId ||
        (asgnList.some((a) => a.id === selectedAssignmentId)
          ? selectedAssignmentId
          : asgnList[0]?.id || '');
      setSelectedAssignmentId(activeAsgn);

      if (activeAsgn) {
        await loadAssignmentDetails(activeAsgn, p);
      } else {
        setCriteria([]);
        setSubmissions([]);
        setRubricScores([]);
      }
    }

    setLoading(false);
  }

  async function loadAssignmentDetails(asgnId: string, currentProfile?: Profile | null) {
    const p = currentProfile || profile;
    const [{ data: critData }, { data: subData }] = await Promise.all([
      supabase
        .from('rubric_criteria')
        .select('*')
        .eq('assignment_id', asgnId)
        .order('sort_order'),
      supabase
        .from('submissions')
        .select('*')
        .eq('assignment_id', asgnId)
        .order('submitted_at', { ascending: false }),
    ]);

    const subList = (subData || []) as Submission[];
    setCriteria((critData || []) as RubricCriterion[]);
    setSubmissions(subList);

    if (subList.length) {
      const { data: scData } = await supabase
        .from('submission_rubric_scores')
        .select('*')
        .in(
          'submission_id',
          subList.map((s) => s.id)
        );
      setRubricScores((scData || []) as SubmissionRubricScore[]);
    } else {
      setRubricScores([]);
    }

    if (p?.role === 'student') {
      const mySub = subList.find((s) => s.student_id === p.id);
      setDriveUrl(mySub?.drive_url || '');
      setDriveCheck(null);
    }
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isLecturer = profile?.role === 'lecturer';
  const activeAssignment = assignments.find((a) => a.id === selectedAssignmentId);
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const studentMap = new Map(enrollments.map((e) => [e.student_id, e.profiles]));

  function applyRubricTemplate(tplId: string) {
    const tpl = templates.find((t) => t.id === tplId);
    if (!tpl) return;
    setNewCriteria(
      tpl.criteria_json.map((c) => ({
        title: c.title,
        description: c.description || '',
        max_points: Number(c.max_points || 25),
      }))
    );
    showToast(`Template rubrik "${tpl.name}" diterapkan.`);
  }

  async function handleCreateAssignment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedClassId || !profile) return;

    const totalRubricMax = newCriteria.reduce((acc, c) => acc + Number(c.max_points || 0), 0);

    const { data: created, error } = await supabase
      .from('assignments')
      .insert({
        class_id: selectedClassId,
        category_id: newAsgn.category_id,
        title: newAsgn.title.trim(),
        instructions: newAsgn.instructions.trim(),
        drive_attachment_url: newAsgn.drive_attachment_url.trim() || null,
        due_date: newAsgn.due_date ? new Date(newAsgn.due_date).toISOString() : null,
        max_score: totalRubricMax > 0 ? totalRubricMax : Number(newAsgn.max_score || 100),
        status: newAsgn.status,
      })
      .select()
      .single();

    if (error || !created) {
      showToast(`Gagal membuat tugas: ${error?.message}`);
      return;
    }

    const asgnId = (created as Assignment).id;

    if (newCriteria.length) {
      await supabase.from('rubric_criteria').insert(
        newCriteria.map((c, idx) => ({
          assignment_id: asgnId,
          title: c.title.trim(),
          description: c.description.trim(),
          max_points: Number(c.max_points || 25),
          sort_order: idx + 1,
        }))
      );
    }

    if (newAsgn.outcome_ids.length) {
      await supabase.from('assignment_outcomes').insert(
        newAsgn.outcome_ids.map((oid) => ({
          assignment_id: asgnId,
          outcome_id: oid,
        }))
      );
    }

    if (newAsgn.save_as_template && newAsgn.template_name.trim()) {
      await supabase.from('rubric_templates').insert({
        lecturer_id: profile.id,
        name: newAsgn.template_name.trim(),
        description: `Disimpan dari ${newAsgn.title.trim()}`,
        criteria_json: newCriteria,
      });
    }

    setCreateOpen(false);
    setNewAsgn((prev) => ({
      ...prev,
      title: '',
      instructions: '',
      drive_attachment_url: '',
      due_date: '',
      outcome_ids: [],
      save_as_template: false,
      template_name: '',
    }));
    showToast('Tugas & rubrik penilaian berhasil dibuat!');
    await loadAll(selectedClassId, asgnId);
  }

  function openGradingStudio(sub: Submission) {
    setGradingSubId(sub.id);
    setGradeFeedback(sub.feedback || '');
    setManualScore(Number(sub.total_score ?? 0));
    const inputs: Record<string, { points: number; comment: string }> = {};
    criteria.forEach((c) => {
      const existing = rubricScores.find(
        (rs) => rs.submission_id === sub.id && rs.criterion_id === c.id
      );
      inputs[c.id] = {
        points: Number(existing?.points_awarded ?? 0),
        comment: existing?.comment || '',
      };
    });
    setGradeInputs(inputs);
  }

  const computedRubricSum = criteria.reduce(
    (acc, c) => acc + Number(gradeInputs[c.id]?.points ?? 0),
    0
  );

  async function handleSaveGrade(publish: boolean) {
    if (!gradingSubId) return;
    setSavingGrade(true);

    if (criteria.length > 0) {
      const payload = criteria.map((c) => ({
        submission_id: gradingSubId,
        criterion_id: c.id,
        points_awarded: Number(gradeInputs[c.id]?.points ?? 0),
        comment: gradeInputs[c.id]?.comment || '',
      }));
      await supabase
        .from('submission_rubric_scores')
        .upsert(payload, { onConflict: 'submission_id,criterion_id' });
    }

    const finalTotal = criteria.length > 0 ? computedRubricSum : Number(manualScore);

    const { error } = await supabase
      .from('submissions')
      .update({
        total_score: finalTotal,
        feedback: gradeFeedback.trim(),
        grading_status: publish ? 'published' : 'ai_draft',
        graded_at: new Date().toISOString(),
      })
      .eq('id', gradingSubId);

    setSavingGrade(false);
    if (error) {
      showToast(`Gagal menyimpan nilai: ${error.message}`);
      return;
    }

    setGradingSubId(null);
    showToast(
      publish
        ? 'Nilai & umpan balik rubrik dipublikasikan ke mahasiswa!'
        : 'Draft penilaian rubrik tersimpan.'
    );
    await loadAssignmentDetails(selectedAssignmentId);
  }

  async function handleValidateDrive() {
    if (!driveUrl.trim()) return;
    setValidatingDrive(true);
    const res = await fetch('/api/drive/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: driveUrl.trim() }),
    });
    const json = await res.json();
    setDriveCheck(json);
    setValidatingDrive(false);
  }

  async function handleStudentSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!profile || !selectedAssignmentId) return;
    setSubmittingDrive(true);

    // Always run 2-layer validation on submit
    const valRes = await fetch('/api/drive/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: driveUrl.trim() }),
    });
    const valJson = await valRes.json();
    setDriveCheck(valJson);

    if (!valJson.validFormat || !valJson.accessible) {
      setSubmittingDrive(false);
      showToast('Periksa tautan Google Drive Anda sebelum mengumpulkan.');
      return;
    }

    const { error } = await supabase.from('submissions').upsert(
      {
        assignment_id: selectedAssignmentId,
        student_id: profile.id,
        drive_url: driveUrl.trim(),
        drive_access_verified: true,
        submitted_at: new Date().toISOString(),
        grading_status: 'pending',
      },
      { onConflict: 'assignment_id,student_id' }
    );

    setSubmittingDrive(false);
    if (error) {
      showToast(`Gagal mengumpulkan: ${error.message}`);
      return;
    }
    showToast('Tautan Google Drive berhasil diverifikasi dan dikumpulkan!');
    await loadAssignmentDetails(selectedAssignmentId);
  }

  const mySubmission =
    !isLecturer && profile
      ? submissions.find((s) => s.student_id === profile.id)
      : null;

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#0D253F] text-white px-4 py-3 rounded-xl shadow-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#5EEAD4]" />
          <span>{toast}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
            Tugas, Proyek &amp; Rubrik Penilaian
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
            Pengumpulan Zero-Blob via tautan Google Drive (validator akses 2 lapis) dan penilaian rubrik kustom + AI Draft MCP.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={selectedClassId}
            onChange={(e) => {
              setSelectedClassId(e.target.value);
              loadAll(e.target.value);
            }}
            className="px-3.5 py-2.5 text-xs font-semibold bg-white border border-[#E8EEF4] rounded-xl focus:outline-none focus:border-[#0D9488]"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.course_code} — {c.name}
              </option>
            ))}
          </select>

          {isLecturer && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0B7F75] text-white text-xs font-semibold shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Buat Tugas &amp; Rubrik</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left List of Assignments */}
        <div className="lg:col-span-4 space-y-2.5">
          {loading ? (
            <div className="lms-card p-6 h-48 animate-pulse bg-slate-100" />
          ) : assignments.length === 0 ? (
            <div className="lms-card p-8 text-center text-xs text-slate-400">
              Belum ada tugas pada kelas ini.
            </div>
          ) : (
            assignments.map((a) => {
              const cat = categoryMap.get(a.category_id);
              const active = a.id === selectedAssignmentId;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    setSelectedAssignmentId(a.id);
                    setGradingSubId(null);
                    loadAssignmentDetails(a.id);
                  }}
                  className={`w-full text-left p-4 rounded-2xl border transition cursor-pointer ${
                    active
                      ? 'bg-[#0D253F] text-white border-[#0D253F] shadow-md'
                      : 'bg-white text-slate-800 border-[#E8EEF4] hover:border-[#0D9488]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                        active
                          ? 'bg-white/15 text-teal-200'
                          : 'bg-teal-50 text-[#0D9488]'
                      }`}
                    >
                      {cat?.name || 'Tugas'}
                    </span>
                    <span
                      className={`text-[10px] font-semibold uppercase ${
                        active ? 'text-slate-300' : 'text-slate-400'
                      }`}
                    >
                      {a.status}
                    </span>
                  </div>
                  <p className="text-sm font-bold leading-snug">{a.title}</p>
                  <p
                    className={`text-[11px] mt-1.5 ${
                      active ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    Skor Maks: {a.max_score} &bull;{' '}
                    {a.due_date
                      ? `Tenggat: ${new Date(a.due_date).toLocaleDateString('id-ID')}`
                      : 'Tanpa tenggat'}
                  </p>
                </button>
              );
            })
          )}
        </div>

        {/* Right Detail / Grading / Student Submission Panel */}
        <div className="lg:col-span-8 space-y-5">
          {!activeAssignment ? (
            <div className="lms-card p-12 text-center text-xs text-slate-400">
              Pilih tugas di sebelah kiri untuk melihat detail rubrik dan pengumpulan.
            </div>
          ) : (
            <>
              {/* Assignment Instructions & Rubric Overview */}
              <div className="lms-card p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-[#0F172A]">
                      {activeAssignment.title}
                    </h2>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      {activeAssignment.instructions || 'Tidak ada instruksi tambahan.'}
                    </p>
                  </div>
                  {activeAssignment.drive_attachment_url && (
                    <a
                      href={activeAssignment.drive_attachment_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F4F7FA] hover:bg-teal-50 border border-[#E8EEF4] text-xs font-semibold text-[#0D253F] shrink-0"
                    >
                      <Link2 className="w-3.5 h-3.5 text-[#0D9488]" />
                      <span>Lampiran Drive</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>

                {criteria.length > 0 && (
                  <div className="pt-3 border-t border-slate-100">
                    <p className="text-xs font-bold text-slate-700 mb-2 flex items-center gap-1.5">
                      <BookMarked className="w-3.5 h-3.5 text-[#0D9488]" />
                      <span>Kriteria Rubrik Penilaian ({criteria.length} Kriteria)</span>
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {criteria.map((c) => (
                        <div
                          key={c.id}
                          className="p-3 rounded-xl bg-[#F4F7FA] border border-[#E8EEF4]"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <p className="text-xs font-bold text-slate-800">{c.title}</p>
                            <span className="text-[11px] font-bold text-[#0D9488] shrink-0">
                              {c.max_points} pt
                            </span>
                          </div>
                          {c.description && (
                            <p className="text-[11px] text-slate-500 mt-1">
                              {c.description}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* STUDENT VIEW: Zero-Blob Google Drive Submission with 2-Layer Validator */}
              {!isLecturer && (
                <div className="lms-card p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
                      <span>Pengumpulan Tautan Google Drive (Zero-Blob)</span>
                    </h3>
                    {mySubmission && (
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                          mySubmission.grading_status === 'published'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {mySubmission.grading_status === 'published'
                          ? `Dinilai: ${mySubmission.total_score}`
                          : 'Terkumpul (Menunggu Penilaian)'}
                      </span>
                    )}
                  </div>

                  {mySubmission?.grading_status === 'published' ? (
                    <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                      <p className="text-xs font-bold text-emerald-900">
                        Nilai Akhir Tugas: {mySubmission.total_score} / {activeAssignment.max_score}
                      </p>
                      <p className="text-xs text-emerald-800">
                        <strong>Umpan Balik Dosen:</strong>{' '}
                        {mySubmission.feedback || 'Tidak ada catatan tambahan.'}
                      </p>
                      <a
                        href={mySubmission.drive_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D9488] hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Lihat Tautan Google Drive Anda</span>
                      </a>
                    </div>
                  ) : (
                    <form onSubmit={handleStudentSubmit} className="space-y-3">
                      <p className="text-xs text-slate-500">
                        Tempelkan tautan Google Docs, Slides, PDF, atau Folder Drive Anda. Pastikan izin berbagi diset ke <strong>&quot;Anyone with the link can view&quot;</strong>.
                      </p>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="url"
                          required
                          value={driveUrl}
                          onChange={(e) => {
                            setDriveUrl(e.target.value);
                            setDriveCheck(null);
                          }}
                          placeholder="https://docs.google.com/document/d/..."
                          className="flex-1 px-3.5 py-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#0D9488]"
                        />
                        <button
                          type="button"
                          onClick={handleValidateDrive}
                          disabled={validatingDrive || !driveUrl.trim()}
                          className="px-4 py-2.5 rounded-xl bg-[#F4F7FA] hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          {validatingDrive ? 'Memeriksa...' : 'Cek Akses Drive'}
                        </button>
                      </div>

                      {driveCheck && (
                        <div
                          className={`p-3 rounded-xl text-xs flex items-start gap-2 border ${
                            driveCheck.validFormat && driveCheck.accessible
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-orange-50 border-orange-200 text-orange-800'
                          }`}
                        >
                          {driveCheck.validFormat && driveCheck.accessible ? (
                            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                          )}
                          <div>
                            <p className="font-bold">{driveCheck.message}</p>
                            {driveCheck.warning && (
                              <p className="mt-0.5 text-[11px]">{driveCheck.warning}</p>
                            )}
                          </div>
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={submittingDrive}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0B7F75] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>
                          {submittingDrive
                            ? 'Memvalidasi & Mengirim...'
                            : mySubmission
                            ? 'Perbarui Tautan Tugas'
                            : 'Kumpulkan Tautan Drive'}
                        </span>
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* LECTURER VIEW: Submissions & Side-by-Side Rubric Grading Studio */}
              {isLecturer && (
                <div className="lms-card p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                      <ClipboardCheck className="w-4 h-4 text-[#0D9488]" />
                      <span>Pengumpulan Mahasiswa ({submissions.length}/{enrollments.length})</span>
                    </h3>
                  </div>

                  {submissions.length === 0 ? (
                    <p className="text-xs text-slate-400 py-6 text-center">
                      Belum ada mahasiswa yang mengumpulkan tautan Google Drive untuk tugas ini.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {submissions.map((sub) => {
                        const st = studentMap.get(sub.student_id);
                        const isGradingThis = gradingSubId === sub.id;
                        return (
                          <div
                            key={sub.id}
                            className="rounded-xl border border-[#E8EEF4] overflow-hidden"
                          >
                            <div className="p-3.5 bg-[#F4F7FA]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="text-xs font-bold text-[#0F172A]">
                                    {st?.full_name || 'Mahasiswa'}{' '}
                                    <span className="font-mono text-slate-400 font-normal">
                                      ({st?.nim || '-'})
                                    </span>
                                  </p>
                                  {sub.grading_status === 'ai_draft' && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-50 text-[#F05A3F] text-[10px] font-bold">
                                      <Sparkles className="w-2.5 h-2.5" />
                                      AI Draft MCP
                                    </span>
                                  )}
                                  {sub.grading_status === 'published' && (
                                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                                      Published • {sub.total_score}
                                    </span>
                                  )}
                                  {sub.grading_status === 'pending' && (
                                    <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold">
                                      Perlu Dinilai
                                    </span>
                                  )}
                                </div>
                                <a
                                  href={sub.drive_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] text-[#0D9488] hover:underline mt-1 truncate max-w-md"
                                >
                                  <FileText className="w-3 h-3 shrink-0" />
                                  <span className="truncate">{sub.drive_url}</span>
                                  <ExternalLink className="w-3 h-3 shrink-0" />
                                </a>
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  isGradingThis
                                    ? setGradingSubId(null)
                                    : openGradingStudio(sub)
                                }
                                className="px-3.5 py-2 rounded-xl bg-[#0D253F] hover:bg-[#173a61] text-white text-xs font-semibold shrink-0 cursor-pointer"
                              >
                                {isGradingThis ? 'Tutup Rubrik' : 'Nilai / Tinjau Rubrik'}
                              </button>
                            </div>

                            {/* Expanded Rubric Grading Panel */}
                            {isGradingThis && (
                              <div className="p-4 bg-white border-t border-[#E8EEF4] space-y-4">
                                {criteria.length > 0 ? (
                                  <div className="space-y-3">
                                    {criteria.map((c) => (
                                      <div
                                        key={c.id}
                                        className="p-3 rounded-xl bg-[#F4F7FA] grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
                                      >
                                        <div className="sm:col-span-5">
                                          <p className="text-xs font-bold text-slate-800">
                                            {c.title}
                                          </p>
                                          <p className="text-[10.5px] text-slate-500">
                                            Maks {c.max_points} poin
                                          </p>
                                        </div>
                                        <div className="sm:col-span-2">
                                          <input
                                            type="number"
                                            min={0}
                                            max={c.max_points}
                                            step="0.5"
                                            value={gradeInputs[c.id]?.points ?? 0}
                                            onChange={(e) =>
                                              setGradeInputs({
                                                ...gradeInputs,
                                                [c.id]: {
                                                  ...gradeInputs[c.id],
                                                  points: Number(e.target.value),
                                                },
                                              })
                                            }
                                            className="w-full px-2.5 py-1.5 text-xs font-bold bg-white border border-slate-200 rounded-lg text-center"
                                          />
                                        </div>
                                        <div className="sm:col-span-5">
                                          <input
                                            type="text"
                                            value={gradeInputs[c.id]?.comment || ''}
                                            onChange={(e) =>
                                              setGradeInputs({
                                                ...gradeInputs,
                                                [c.id]: {
                                                  ...gradeInputs[c.id],
                                                  comment: e.target.value,
                                                },
                                              })
                                            }
                                            placeholder="Catatan kriteria..."
                                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                                          />
                                        </div>
                                      </div>
                                    ))}
                                    <div className="flex items-center justify-between px-1">
                                      <span className="text-xs font-semibold text-slate-600">
                                        Total Skor Rubrik Otomatis
                                      </span>
                                      <span className="text-base font-extrabold text-[#0D9488]">
                                        {computedRubricSum} / {activeAssignment.max_score}
                                      </span>
                                    </div>
                                  </div>
                                ) : (
                                  <div>
                                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                                      Skor Total (0 – {activeAssignment.max_score})
                                    </label>
                                    <input
                                      type="number"
                                      min={0}
                                      max={activeAssignment.max_score}
                                      value={manualScore}
                                      onChange={(e) => setManualScore(Number(e.target.value))}
                                      className="w-32 px-3 py-2 text-xs font-bold border border-slate-200 rounded-xl"
                                    />
                                  </div>
                                )}

                                <div>
                                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                                    Umpan Balik Terstruktur
                                  </label>
                                  <textarea
                                    rows={2}
                                    value={gradeFeedback}
                                    onChange={(e) => setGradeFeedback(e.target.value)}
                                    placeholder="Komentar evaluasi untuk mahasiswa..."
                                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                                  />
                                </div>

                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    disabled={savingGrade}
                                    onClick={() => handleSaveGrade(false)}
                                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                                  >
                                    Simpan Draft
                                  </button>
                                  <button
                                    type="button"
                                    disabled={savingGrade}
                                    onClick={() => handleSaveGrade(true)}
                                    className="px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0B7F75] text-white text-xs font-semibold cursor-pointer"
                                  >
                                    Publikasikan Nilai
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Create Assignment + Dynamic Rubric Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-[#E8EEF4] shadow-2xl w-full max-w-2xl p-6 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-[#0F172A]">
                Buat Tugas Baru &amp; Rubrik Penilaian
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateAssignment} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Judul Tugas / Proyek / Ujian *
                  </label>
                  <input
                    required
                    value={newAsgn.title}
                    onChange={(e) => setNewAsgn({ ...newAsgn, title: e.target.value })}
                    placeholder="Tugas 2: Rancangan Skema Database"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Komponen SIAKAD *
                  </label>
                  <select
                    required
                    value={newAsgn.category_id}
                    onChange={(e) =>
                      setNewAsgn({ ...newAsgn, category_id: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                  >
                    {categories
                      .filter((c) => c.siakad_key !== 'participatory')
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.weight_percent}%)
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Tenggat Waktu
                  </label>
                  <input
                    type="datetime-local"
                    value={newAsgn.due_date}
                    onChange={(e) => setNewAsgn({ ...newAsgn, due_date: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Tautan Lampiran Panduan Drive (Opsional)
                  </label>
                  <input
                    type="url"
                    value={newAsgn.drive_attachment_url}
                    onChange={(e) =>
                      setNewAsgn({ ...newAsgn, drive_attachment_url: e.target.value })
                    }
                    placeholder="https://docs.google.com/..."
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Instruksi Tugas
                </label>
                <textarea
                  rows={2}
                  value={newAsgn.instructions}
                  onChange={(e) =>
                    setNewAsgn({ ...newAsgn, instructions: e.target.value })
                  }
                  placeholder="Jelaskan instruksi pengerjaan dan format tautan Google Drive..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>

              {outcomes.length > 0 && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1.5">
                    Pemetaan CPMK / Sub-CPMK (Opsional)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {outcomes.map((o) => {
                      const checked = newAsgn.outcome_ids.includes(o.id);
                      return (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() =>
                            setNewAsgn({
                              ...newAsgn,
                              outcome_ids: checked
                                ? newAsgn.outcome_ids.filter((id) => id !== o.id)
                                : [...newAsgn.outcome_ids, o.id],
                            })
                          }
                          className={`px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                            checked
                              ? 'bg-[#0D9488] text-white border-[#0D9488]'
                              : 'bg-slate-50 text-slate-600 border-slate-200'
                          }`}
                        >
                          {o.code}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Dynamic Rubric Builder */}
              <div className="p-4 rounded-xl bg-[#F4F7FA] border border-[#E8EEF4] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#0F172A]">
                    Rubrik Penilaian Kustom (Total:{' '}
                    {newCriteria.reduce((acc, c) => acc + Number(c.max_points || 0), 0)}{' '}
                    poin)
                  </p>
                  {templates.length > 0 && (
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) applyRubricTemplate(e.target.value);
                      }}
                      className="px-2.5 py-1 text-[11px] bg-white border border-slate-200 rounded-lg"
                    >
                      <option value="">Muat Template Rubrik...</option>
                      {templates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {newCriteria.map((c, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      required
                      value={c.title}
                      onChange={(e) => {
                        const next = [...newCriteria];
                        next[idx] = { ...c, title: e.target.value };
                        setNewCriteria(next);
                      }}
                      placeholder="Nama kriteria"
                      className="col-span-5 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                    <input
                      value={c.description}
                      onChange={(e) => {
                        const next = [...newCriteria];
                        next[idx] = { ...c, description: e.target.value };
                        setNewCriteria(next);
                      }}
                      placeholder="Deskripsi skala"
                      className="col-span-4 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                    <input
                      type="number"
                      min={1}
                      required
                      value={c.max_points}
                      onChange={(e) => {
                        const next = [...newCriteria];
                        next[idx] = { ...c, max_points: Number(e.target.value) };
                        setNewCriteria(next);
                      }}
                      className="col-span-2 px-2 py-1.5 text-xs font-bold text-center bg-white border border-slate-200 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setNewCriteria(newCriteria.filter((_, i) => i !== idx))
                      }
                      className="col-span-1 text-slate-400 hover:text-red-500 flex justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setNewCriteria([
                        ...newCriteria,
                        { title: '', description: '', max_points: 20 },
                      ])
                    }
                    className="text-xs font-semibold text-[#0D9488] hover:underline cursor-pointer"
                  >
                    + Tambah Kriteria Rubrik
                  </button>

                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600">
                    <input
                      type="checkbox"
                      checked={newAsgn.save_as_template}
                      onChange={(e) =>
                        setNewAsgn({ ...newAsgn, save_as_template: e.target.checked })
                      }
                    />
                    <span>Simpan sebagai template</span>
                  </label>
                </div>

                {newAsgn.save_as_template && (
                  <input
                    value={newAsgn.template_name}
                    onChange={(e) =>
                      setNewAsgn({ ...newAsgn, template_name: e.target.value })
                    }
                    placeholder="Nama template rubrik baru..."
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#0D9488] hover:bg-[#0B7F75] rounded-xl cursor-pointer"
                >
                  Simpan Tugas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
