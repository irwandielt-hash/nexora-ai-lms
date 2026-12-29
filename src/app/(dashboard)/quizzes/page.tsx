'use client';

import { useEffect, useState, useRef } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
  CourseClass,
  GradeCategory,
  Profile,
  Quiz,
  QuizAttempt,
  QuizQuestion,
} from '@/types/lms';
import {
  CheckCircle2,
  Clock,
  Download,
  HelpCircle,
  Play,
  Plus,
  Send,
  Shuffle,
  Trash2,
  Upload,
  X,
} from 'lucide-react';

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function QuizzesPage() {
  const supabase = createClient();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [classes, setClasses] = useState<CourseClass[]>([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [quizCategoryId, setQuizCategoryId] = useState('');
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [selectedQuizId, setSelectedQuizId] = useState('');
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Create Quiz Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newQuiz, setNewQuiz] = useState({
    title: '',
    description: '',
    duration_minutes: 20,
    max_attempts: 2,
    shuffle_questions: true,
    shuffle_options: true,
    scoring_policy: 'highest' as 'highest' | 'latest',
  });

  // Add manual question form (Lecturer)
  const [newQ, setNewQ] = useState({
    question_text: '',
    A: '',
    B: '',
    C: '',
    D: '',
    E: '',
    correct_option: 'A',
    points: 20,
  });

  // Excel import
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);

  // Student Live Quiz Runner state
  const [activeAttempt, setActiveAttempt] = useState<QuizAttempt | null>(null);
  const [runnerQuestions, setRunnerQuestions] = useState<
    Array<QuizQuestion & { optionKeys: string[] }>
  >([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [submittingQuiz, setSubmittingQuiz] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }

  async function loadAll(targetClassId?: string, targetQuizId?: string) {
    setLoading(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const [{ data: prof }, { data: clsData }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).single(),
      supabase.from('classes').select('*').order('course_code'),
    ]);

    const p = prof as Profile;
    setProfile(p);
    const clsList = (clsData || []) as CourseClass[];
    setClasses(clsList);

    const activeCls = targetClassId || selectedClassId || clsList[0]?.id || '';
    setSelectedClassId(activeCls);

    if (activeCls) {
      const [{ data: catData }, { data: qzData }] = await Promise.all([
        supabase
          .from('grade_categories')
          .select('*')
          .eq('class_id', activeCls)
          .eq('siakad_key', 'quiz')
          .maybeSingle(),
        supabase
          .from('quizzes')
          .select('*')
          .eq('class_id', activeCls)
          .order('created_at', { ascending: false }),
      ]);

      setQuizCategoryId((catData as GradeCategory | null)?.id || '');
      const qzList = (qzData || []) as Quiz[];
      setQuizzes(qzList);

      const activeQz =
        targetQuizId ||
        (qzList.some((q) => q.id === selectedQuizId)
          ? selectedQuizId
          : qzList[0]?.id || '');
      setSelectedQuizId(activeQz);

      if (activeQz) {
        await loadQuizDetails(activeQz, p);
      } else {
        setQuestions([]);
        setAttempts([]);
      }
    }

    setLoading(false);
  }

  async function loadQuizDetails(quizId: string, currentProfile?: Profile | null) {
    const p = currentProfile || profile;
    const { data: attData } = await supabase
      .from('quiz_attempts')
      .select('*')
      .eq('quiz_id', quizId)
      .order('attempt_number', { ascending: false });
    setAttempts((attData || []) as QuizAttempt[]);

    if (p?.role === 'lecturer') {
      const { data: qData } = await supabase
        .from('quiz_questions')
        .select('*')
        .eq('quiz_id', quizId)
        .order('sort_order');
      setQuestions((qData || []) as QuizQuestion[]);
    } else {
      // Students NEVER query quiz_questions directly; use secure RPC without correct_option
      const { data: qData } = await supabase.rpc('get_student_quiz_questions', {
        p_quiz_id: quizId,
      });
      setQuestions((qData || []) as QuizQuestion[]);
    }
  }

  useEffect(() => {
    loadAll();
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isLecturer = profile?.role === 'lecturer';
  const activeQuiz = quizzes.find((q) => q.id === selectedQuizId);

  async function handleCreateQuiz(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedClassId || !quizCategoryId) return;

    const { data, error } = await supabase
      .from('quizzes')
      .insert({
        class_id: selectedClassId,
        category_id: quizCategoryId,
        title: newQuiz.title.trim(),
        description: newQuiz.description.trim(),
        duration_minutes: Number(newQuiz.duration_minutes || 20),
        max_attempts: Number(newQuiz.max_attempts || 1),
        shuffle_questions: newQuiz.shuffle_questions,
        shuffle_options: newQuiz.shuffle_options,
        scoring_policy: newQuiz.scoring_policy,
        status: 'published',
      })
      .select()
      .single();

    if (error || !data) {
      showToast(`Gagal membuat quiz: ${error?.message}`);
      return;
    }

    setCreateOpen(false);
    setNewQuiz({
      title: '',
      description: '',
      duration_minutes: 20,
      max_attempts: 2,
      shuffle_questions: true,
      shuffle_options: true,
      scoring_policy: 'highest',
    });
    showToast('Quiz baru berhasil dibuat!');
    await loadAll(selectedClassId, (data as Quiz).id);
  }

  async function handleAddQuestion(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedQuizId) return;
    const options: Record<string, string> = {};
    if (newQ.A.trim()) options.A = newQ.A.trim();
    if (newQ.B.trim()) options.B = newQ.B.trim();
    if (newQ.C.trim()) options.C = newQ.C.trim();
    if (newQ.D.trim()) options.D = newQ.D.trim();
    if (newQ.E.trim()) options.E = newQ.E.trim();

    const { error } = await supabase.from('quiz_questions').insert({
      quiz_id: selectedQuizId,
      question_text: newQ.question_text.trim(),
      options_json: options,
      correct_option: newQ.correct_option,
      points: Number(newQ.points || 10),
      sort_order: questions.length + 1,
    });

    if (error) {
      showToast(`Gagal menambah soal: ${error.message}`);
      return;
    }

    setNewQ({
      question_text: '',
      A: '',
      B: '',
      C: '',
      D: '',
      E: '',
      correct_option: 'A',
      points: 20,
    });
    showToast('Soal pilihan ganda ditambahkan!');
    await loadQuizDetails(selectedQuizId);
  }

  async function handleDeleteQuestion(id: string) {
    await supabase.from('quiz_questions').delete().eq('id', id);
    await loadQuizDetails(selectedQuizId);
  }

  async function handleImportExcel(e: React.FormEvent) {
    e.preventDefault();
    if (!excelFile || !selectedQuizId) return;
    setImporting(true);
    const fd = new FormData();
    fd.append('file', excelFile);
    fd.append('quiz_id', selectedQuizId);
    const res = await fetch('/api/quizzes/import', { method: 'POST', body: fd });
    const json = await res.json();
    setImporting(false);
    if (!res.ok) {
      showToast(json.error || 'Gagal mengimpor soal.');
      return;
    }
    setExcelFile(null);
    showToast(`${json.imported_count} soal berhasil diimpor dari Excel!`);
    await loadQuizDetails(selectedQuizId);
  }

  async function handleStartQuiz() {
    if (!activeQuiz) return;
    const { data, error } = await supabase.rpc('start_quiz_attempt', {
      p_quiz_id: activeQuiz.id,
    });

    if (error) {
      showToast(error.message);
      return;
    }

    const attempt = data as QuizAttempt;
    const { data: qData } = await supabase.rpc('get_student_quiz_questions', {
      p_quiz_id: activeQuiz.id,
    });
    const rawQs = (qData || []) as QuizQuestion[];
    const orderedQs = activeQuiz.shuffle_questions ? shuffleArray(rawQs) : rawQs;
    const prepared = orderedQs.map((q) => {
      const keys = Object.keys(q.options_json || {});
      return {
        ...q,
        optionKeys: activeQuiz.shuffle_options ? shuffleArray(keys) : keys,
      };
    });

    // Server-synced remaining seconds
    const elapsedSec = Math.floor(
      (Date.now() - new Date(attempt.started_at).getTime()) / 1000
    );
    const remaining = Math.max(5, activeQuiz.duration_minutes * 60 - elapsedSec);

    setActiveAttempt(attempt);
    setRunnerQuestions(prepared);
    setAnswers({});
    setSecondsLeft(remaining);

    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          if (timerRef.current) clearInterval(timerRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }

  // Auto-submit when timer hits 0
  useEffect(() => {
    if (activeAttempt && secondsLeft === 0 && !submittingQuiz) {
      handleSubmitAttempt(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft]);

  async function handleSubmitAttempt(isAuto = false) {
    if (!activeAttempt || submittingQuiz) return;
    setSubmittingQuiz(true);
    if (timerRef.current) clearInterval(timerRef.current);

    const { data, error } = await supabase.rpc('submit_quiz_attempt', {
      p_attempt_id: activeAttempt.id,
      p_answers: answers,
    });

    setSubmittingQuiz(false);
    setActiveAttempt(null);

    if (error) {
      showToast(error.message);
      return;
    }

    const res = data as { score: number; correct_count: number; total_questions: number };
    showToast(
      `${isAuto ? 'Waktu habis (auto-submit)! ' : ''}Quiz selesai — Skor Anda: ${res.score} (${res.correct_count}/${res.total_questions} benar).`
    );
    await loadQuizDetails(selectedQuizId);
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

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
            Sistem Quiz Pilihan Ganda
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
            Timer tervalidasi server, acak soal &amp; opsi, impor bank soal Excel, serta proteksi RLS kunci jawaban.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={selectedClassId}
            onChange={(e) => {
              setSelectedClassId(e.target.value);
              loadAll(e.target.value);
            }}
            className="px-3.5 py-2.5 text-xs font-semibold bg-white border border-[#E8EEF4] rounded-xl"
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
              <span>Buat Quiz Baru</span>
            </button>
          )}
        </div>
      </div>

      {/* LIVE STUDENT QUIZ RUNNER (Fullscreen Focused Card) */}
      {activeAttempt && activeQuiz ? (
        <div className="lms-card p-5 sm:p-6 space-y-5 border-teal-300">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 sticky top-[68px] bg-white z-10 py-2">
            <div>
              <span className="text-[10.5px] font-bold text-[#0D9488] uppercase">
                Percobaan ke-{activeAttempt.attempt_number}
              </span>
              <h2 className="text-lg font-bold text-[#0F172A]">{activeQuiz.title}</h2>
            </div>
            <div className="flex items-center gap-3">
              <div
                className={`px-3.5 py-2 rounded-xl font-mono text-sm font-bold flex items-center gap-2 ${
                  secondsLeft < 60
                    ? 'bg-red-50 text-red-600 animate-pulse'
                    : 'bg-[#0D253F] text-white'
                }`}
              >
                <Clock className="w-4 h-4 text-[#5EEAD4]" />
                <span>
                  {mm}:{ss}
                </span>
              </div>
              <button
                type="button"
                disabled={submittingQuiz}
                onClick={() => handleSubmitAttempt(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0B7F75] text-white text-xs font-semibold cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Kumpulkan Jawaban</span>
              </button>
            </div>
          </div>

          <div className="space-y-4">
            {runnerQuestions.map((q, idx) => (
              <div
                key={q.id}
                className="p-4 rounded-2xl bg-[#F4F7FA] border border-[#E8EEF4] space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold text-[#0F172A]">
                    {idx + 1}. {q.question_text}
                  </p>
                  <span className="text-[11px] font-semibold text-slate-400 shrink-0">
                    {q.points} poin
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {q.optionKeys.map((optKey) => {
                    const selected = answers[q.id] === optKey;
                    return (
                      <button
                        key={optKey}
                        type="button"
                        onClick={() => setAnswers({ ...answers, [q.id]: optKey })}
                        className={`text-left px-3.5 py-2.5 rounded-xl border text-xs transition flex items-center gap-3 cursor-pointer ${
                          selected
                            ? 'bg-[#0D9488] text-white border-[#0D9488] font-semibold'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-[#0D9488]'
                        }`}
                      >
                        <span
                          className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ${
                            selected
                              ? 'bg-white/20 text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {optKey}
                        </span>
                        <span>{q.options_json[optKey]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Quiz List */}
          <div className="lg:col-span-4 space-y-2.5">
            {loading ? (
              <div className="lms-card p-6 h-40 animate-pulse bg-slate-100" />
            ) : quizzes.length === 0 ? (
              <div className="lms-card p-8 text-center text-xs text-slate-400">
                Belum ada quiz pada kelas ini.
              </div>
            ) : (
              quizzes.map((q) => {
                const active = q.id === selectedQuizId;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      setSelectedQuizId(q.id);
                      loadQuizDetails(q.id);
                    }}
                    className={`w-full text-left p-4 rounded-2xl border transition cursor-pointer ${
                      active
                        ? 'bg-[#0D253F] text-white border-[#0D253F] shadow-md'
                        : 'bg-white text-slate-800 border-[#E8EEF4] hover:border-[#0D9488]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10.5px] font-bold text-[#14B8A6]">
                        {q.duration_minutes} Menit &bull; Maks {q.max_attempts}x
                      </span>
                      <span className="text-[10px] uppercase opacity-70">{q.status}</span>
                    </div>
                    <p className="text-sm font-bold">{q.title}</p>
                    <p className={`text-[11px] mt-1 ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                      Penilaian: {q.scoring_policy === 'highest' ? 'Nilai Tertinggi' : 'Percobaan Terakhir'}
                    </p>
                  </button>
                );
              })
            )}
          </div>

          {/* Right Panel */}
          <div className="lg:col-span-8 space-y-5">
            {!activeQuiz ? (
              <div className="lms-card p-12 text-center text-xs text-slate-400">
                Pilih quiz di sebelah kiri.
              </div>
            ) : (
              <>
                <div className="lms-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold text-[#0F172A]">{activeQuiz.title}</h2>
                    <p className="text-xs text-slate-500 mt-0.5">{activeQuiz.description}</p>
                    <div className="flex flex-wrap items-center gap-3 mt-2.5 text-[11px] font-semibold text-slate-600">
                      <span className="flex items-center gap-1">
                        <HelpCircle className="w-3.5 h-3.5 text-[#0D9488]" />
                        {questions.length} Soal
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#3B82C4]" />
                        {activeQuiz.duration_minutes} Menit
                      </span>
                      {activeQuiz.shuffle_questions && (
                        <span className="flex items-center gap-1 text-teal-700">
                          <Shuffle className="w-3.5 h-3.5" /> Acak Soal &amp; Opsi
                        </span>
                      )}
                    </div>
                  </div>

                  {!isLecturer && (
                    <button
                      type="button"
                      onClick={handleStartQuiz}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0B7F75] text-white text-xs font-semibold shadow-sm cursor-pointer shrink-0"
                    >
                      <Play className="w-4 h-4" />
                      <span>Mulai Kerjakan Quiz</span>
                    </button>
                  )}
                </div>

                {/* Attempts History */}
                <div className="lms-card p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    Riwayat Pengerjaan ({attempts.length})
                  </h3>
                  {attempts.length === 0 ? (
                    <p className="text-xs text-slate-400">Belum ada riwayat pengerjaan.</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {attempts.map((a) => (
                        <div
                          key={a.id}
                          className="p-3 rounded-xl bg-[#F4F7FA] border border-[#E8EEF4] flex items-center justify-between"
                        >
                          <div>
                            <p className="text-xs font-bold text-slate-800">
                              Percobaan #{a.attempt_number}
                            </p>
                            <p className="text-[10.5px] text-slate-400">
                              {a.submitted_at
                                ? `Dikirim ${new Date(a.submitted_at).toLocaleString('id-ID')}`
                                : 'Sedang berlangsung'}
                            </p>
                          </div>
                          <span className="px-3 py-1 rounded-lg bg-teal-50 text-[#0D9488] text-sm font-extrabold">
                            {a.score !== null ? a.score : '-'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Lecturer Question Bank + Excel Import */}
                {isLecturer && (
                  <>
                    <div className="lms-card p-5 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-[#0F172A]">
                          Impor Bank Soal via Excel (.xlsx)
                        </h3>
                        <a
                          href="/api/quizzes/template"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3B82C4] hover:underline"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Unduh Template Soal (.xlsx)</span>
                        </a>
                      </div>
                      <form onSubmit={handleImportExcel} className="flex flex-col sm:flex-row gap-2.5">
                        <input
                          type="file"
                          accept=".xlsx"
                          onChange={(e) => setExcelFile(e.target.files?.[0] || null)}
                          className="flex-1 text-xs file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-[#F4F7FA] file:text-xs file:font-semibold"
                        />
                        <button
                          type="submit"
                          disabled={!excelFile || importing}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D253F] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{importing ? 'Mengimpor...' : 'Impor Soal'}</span>
                        </button>
                      </form>
                    </div>

                    <div className="lms-card p-5 space-y-4">
                      <h3 className="text-sm font-bold text-[#0F172A]">
                        Tambah Soal Manual &amp; Daftar Bank Soal ({questions.length})
                      </h3>

                      <form
                        onSubmit={handleAddQuestion}
                        className="p-4 rounded-xl bg-[#F4F7FA] border border-[#E8EEF4] space-y-3"
                      >
                        <textarea
                          required
                          rows={2}
                          value={newQ.question_text}
                          onChange={(e) =>
                            setNewQ({ ...newQ, question_text: e.target.value })
                          }
                          placeholder="Tulis pertanyaan pilihan ganda..."
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                        />
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {(['A', 'B', 'C', 'D', 'E'] as const).map((k) => (
                            <input
                              key={k}
                              required={k === 'A' || k === 'B'}
                              value={newQ[k]}
                              onChange={(e) => setNewQ({ ...newQ, [k]: e.target.value })}
                              placeholder={`Opsi ${k}${k === 'A' || k === 'B' ? ' *' : ' (opsional)'}`}
                              className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                            />
                          ))}
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-3">
                            <label className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                              <span>Kunci:</span>
                              <select
                                value={newQ.correct_option}
                                onChange={(e) =>
                                  setNewQ({ ...newQ, correct_option: e.target.value })
                                }
                                className="px-2 py-1 bg-white border border-slate-200 rounded-lg font-bold"
                              >
                                {['A', 'B', 'C', 'D', 'E'].map((k) => (
                                  <option key={k} value={k}>
                                    {k}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                              <span>Poin:</span>
                              <input
                                type="number"
                                min={1}
                                value={newQ.points}
                                onChange={(e) =>
                                  setNewQ({ ...newQ, points: Number(e.target.value) })
                                }
                                className="w-16 px-2 py-1 bg-white border border-slate-200 rounded-lg text-center"
                              />
                            </label>
                          </div>
                          <button
                            type="submit"
                            className="px-4 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
                          >
                            + Tambah Soal
                          </button>
                        </div>
                      </form>

                      <div className="space-y-2.5">
                        {questions.map((q, idx) => (
                          <div
                            key={q.id}
                            className="p-3.5 rounded-xl border border-[#E8EEF4] flex items-start justify-between gap-3"
                          >
                            <div>
                              <p className="text-xs font-bold text-[#0F172A]">
                                {idx + 1}. {q.question_text}
                              </p>
                              <div className="flex flex-wrap gap-2 mt-1.5">
                                {Object.entries(q.options_json || {}).map(([k, v]) => (
                                  <span
                                    key={k}
                                    className={`px-2 py-0.5 rounded-md text-[11px] ${
                                      k === q.correct_option
                                        ? 'bg-emerald-50 text-emerald-700 font-bold border border-emerald-200'
                                        : 'bg-slate-50 text-slate-600'
                                    }`}
                                  >
                                    {k}. {v}
                                  </span>
                                ))}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteQuestion(q.id)}
                              className="p-1.5 text-slate-400 hover:text-red-500 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Create Quiz Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E8EEF4] shadow-2xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-[#0F172A]">Buat Quiz Baru</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateQuiz} className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Judul Quiz *
                </label>
                <input
                  required
                  value={newQuiz.title}
                  onChange={(e) => setNewQuiz({ ...newQuiz, title: e.target.value })}
                  placeholder="Quiz 2: Optimasi Query PostgreSQL"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Deskripsi
                </label>
                <textarea
                  rows={2}
                  value={newQuiz.description}
                  onChange={(e) =>
                    setNewQuiz({ ...newQuiz, description: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Durasi (Menit)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={newQuiz.duration_minutes}
                    onChange={(e) =>
                      setNewQuiz({ ...newQuiz, duration_minutes: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Maks Percobaan
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={newQuiz.max_attempts}
                    onChange={(e) =>
                      setNewQuiz({ ...newQuiz, max_attempts: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                  />
                </div>
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-600 pt-1">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={newQuiz.shuffle_questions}
                    onChange={(e) =>
                      setNewQuiz({ ...newQuiz, shuffle_questions: e.target.checked })
                    }
                  />
                  <span>Acak soal</span>
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={newQuiz.shuffle_options}
                    onChange={(e) =>
                      setNewQuiz({ ...newQuiz, shuffle_options: e.target.checked })
                    }
                  />
                  <span>Acak opsi</span>
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#0D9488] rounded-xl cursor-pointer"
                >
                  Simpan Quiz
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
