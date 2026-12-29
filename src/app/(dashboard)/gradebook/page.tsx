'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { computeClassGradebook, computeCpmkAttainment, CpmkAttainmentRow } from '@/lib/grades';
import {
  Assignment,
  AttendanceRecord,
  AttendanceSession,
  ClassEnrollment,
  CourseClass,
  GradeCategory,
  LearningOutcome,
  Profile,
  Quiz,
  QuizAttempt,
  StudentGradeRow,
  Submission,
} from '@/types/lms';
import {
  Download,
  FileSpreadsheet,
  Sliders,
  Target,
} from 'lucide-react';

export default function GradebookPage() {
  const supabase = createClient();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [classes, setClasses] = useState<CourseClass[]>([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [categories, setCategories] = useState<GradeCategory[]>([]);
  const [gradeRows, setGradeRows] = useState<StudentGradeRow[]>([]);
  const [cpmkRows, setCpmkRows] = useState<CpmkAttainmentRow[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadGradebook(targetClassId?: string) {
    setLoading(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const [{ data: prof }, { data: clsData }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).single(),
      supabase.from('classes').select('*').order('course_code'),
    ]);

    setProfile(prof as Profile);
    const clsList = (clsData || []) as CourseClass[];
    setClasses(clsList);

    const activeId = targetClassId || selectedClassId || clsList[0]?.id || '';
    setSelectedClassId(activeId);
    const courseClass = clsList.find((c) => c.id === activeId);

    if (courseClass) {
      const [
        { data: catData },
        { data: enrData },
        { data: sessData },
        { data: asgnData },
        { data: quizData },
        { data: loData },
      ] = await Promise.all([
        supabase.from('grade_categories').select('*').eq('class_id', activeId).order('sort_order'),
        supabase
          .from('class_enrollments')
          .select('*, profiles(id, full_name, nim, email, role)')
          .eq('class_id', activeId),
        supabase.from('attendance_sessions').select('*').eq('class_id', activeId),
        supabase.from('assignments').select('*').eq('class_id', activeId),
        supabase.from('quizzes').select('*').eq('class_id', activeId),
        supabase.from('learning_outcomes').select('*').eq('class_id', activeId).order('code'),
      ]);

      const cats = (catData || []) as GradeCategory[];
      const enrs = (enrData || []) as unknown as ClassEnrollment[];
      const sessions = (sessData || []) as AttendanceSession[];
      const assignments = (asgnData || []) as Assignment[];
      const quizzes = (quizData || []) as Quiz[];
      const outcomes = (loData || []) as LearningOutcome[];

      const sessIds = sessions.map((s) => s.id);
      const asgnIds = assignments.map((a) => a.id);
      const quizIds = quizzes.map((q) => q.id);
      const loIds = outcomes.map((o) => o.id);

      const [{ data: recData }, { data: subData }, { data: attData }, { data: mapData }] =
        await Promise.all([
          sessIds.length
            ? supabase.from('attendance_records').select('*').in('session_id', sessIds)
            : Promise.resolve({ data: [] }),
          asgnIds.length
            ? supabase.from('submissions').select('*').in('assignment_id', asgnIds)
            : Promise.resolve({ data: [] }),
          quizIds.length
            ? supabase.from('quiz_attempts').select('*').in('quiz_id', quizIds)
            : Promise.resolve({ data: [] }),
          loIds.length
            ? supabase.from('assignment_outcomes').select('*').in('outcome_id', loIds)
            : Promise.resolve({ data: [] }),
        ]);

      setCategories(cats);
      const rows = computeClassGradebook({
        courseClass,
        categories: cats,
        enrollments: enrs,
        sessions,
        records: (recData || []) as AttendanceRecord[],
        assignments,
        submissions: (subData || []) as Submission[],
        quizzes,
        quizAttempts: (attData || []) as QuizAttempt[],
      });
      setGradeRows(rows);

      const cpmk = computeCpmkAttainment({
        outcomes,
        mappings: (mapData || []) as Array<{
          assignment_id: string | null;
          quiz_id: string | null;
          outcome_id: string;
        }>,
        assignments,
        submissions: (subData || []) as Submission[],
        quizzes,
        quizAttempts: (attData || []) as QuizAttempt[],
        studentIds: enrs.map((e) => e.student_id),
      });
      setCpmkRows(cpmk);
    }

    setLoading(false);
  }

  useEffect(() => {
    loadGradebook();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isLecturer = profile?.role === 'lecturer';
  const weightMap = new Map(categories.map((c) => [c.siakad_key, c.weight_percent]));

  function letterBadgeColor(letter: string) {
    if (letter.startsWith('A')) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (letter.startsWith('B')) return 'bg-sky-50 text-sky-700 border-sky-200';
    if (letter.startsWith('C')) return 'bg-amber-50 text-amber-700 border-amber-200';
    return 'bg-red-50 text-red-700 border-red-200';
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
            Rekap Nilai &amp; Ekspor SIAKAD
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
            Kalkulasi otomatis 6 komponen baku SIAKAD, konversi skala 10 tingkat (T–A), capaian CPMK, dan ekspor 4-sheet Excel siap unggah.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={selectedClassId}
            onChange={(e) => {
              setSelectedClassId(e.target.value);
              loadGradebook(e.target.value);
            }}
            className="px-3.5 py-2.5 text-xs font-semibold bg-white border border-[#E8EEF4] rounded-xl"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.course_code} — {c.name} (Kelas {c.class_group})
              </option>
            ))}
          </select>

          {isLecturer && selectedClassId && (
            <>
              <a
                href={`/api/export/siakad?classId=${selectedClassId}`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0B7F75] text-white text-xs font-semibold shadow-sm transition"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Ekspor SIAKAD 4 Sheet (.xlsx)</span>
              </a>
              <a
                href={`/api/export/recap?classId=${selectedClassId}`}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#0D253F] hover:bg-[#17395E] text-white text-xs font-semibold transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Rekap Absensi &amp; CPMK</span>
              </a>
            </>
          )}
        </div>
      </div>

      {/* 6 Component Weight Summary Strip */}
      <div className="lms-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {categories.map((cat) => (
            <span
              key={cat.id}
              className="px-2.5 py-1 rounded-lg bg-[#F4F7FA] border border-[#E8EEF4] text-[11px] font-semibold text-slate-700"
            >
              {cat.name}: <strong className="text-[#0D9488]">{cat.weight_percent}%</strong>
            </span>
          ))}
        </div>
        {isLecturer && selectedClassId && (
          <Link
            href={`/classes/${selectedClassId}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D9488] hover:underline"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Atur Bobot &amp; Skala</span>
          </Link>
        )}
      </div>

      {/* Main SIAKAD Gradebook Table */}
      <div className="lms-card p-5 overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-[#0D253F] text-white text-left">
              <th className="py-3 px-3 rounded-l-xl font-bold text-center">No</th>
              <th className="py-3 px-3 font-bold">NIM</th>
              <th className="py-3 px-3 font-bold">Nama Mahasiswa</th>
              <th className="py-3 px-3 font-bold">idkrs</th>
              <th className="py-3 px-2.5 font-bold text-right">
                Partisipatif ({weightMap.get('participatory') ?? 0}%)
              </th>
              <th className="py-3 px-2.5 font-bold text-right">
                Proyek ({weightMap.get('project') ?? 0}%)
              </th>
              <th className="py-3 px-2.5 font-bold text-right">
                Quiz ({weightMap.get('quiz') ?? 0}%)
              </th>
              <th className="py-3 px-2.5 font-bold text-right">
                Tugas ({weightMap.get('assignment') ?? 0}%)
              </th>
              <th className="py-3 px-2.5 font-bold text-right">
                UTS ({weightMap.get('uts') ?? 0}%)
              </th>
              <th className="py-3 px-2.5 font-bold text-right">
                UAS ({weightMap.get('uas') ?? 0}%)
              </th>
              <th className="py-3 px-3 font-bold text-right">Nilai Akhir</th>
              <th className="py-3 px-3 rounded-r-xl font-bold text-center">Huruf</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={12} className="py-8 text-center text-slate-400">
                  Menghitung nilai SIAKAD...
                </td>
              </tr>
            ) : gradeRows.length === 0 ? (
              <tr>
                <td colSpan={12} className="py-8 text-center text-slate-400">
                  Belum ada data mahasiswa pada kelas ini.
                </td>
              </tr>
            ) : (
              gradeRows.map((row, idx) => (
                <tr key={row.student_id} className="hover:bg-[#F4F7FA]/70">
                  <td className="py-2.5 px-3 text-center text-slate-400">{idx + 1}</td>
                  <td className="py-2.5 px-3 font-mono font-semibold text-[#0D253F]">
                    {row.nim}
                  </td>
                  <td className="py-2.5 px-3 font-semibold text-slate-800">
                    {row.full_name}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-500">
                    {row.idkrs || '-'}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono">{row.participatory.toFixed(1)}</td>
                  <td className="py-2.5 px-2.5 text-right font-mono">{row.project.toFixed(1)}</td>
                  <td className="py-2.5 px-2.5 text-right font-mono">{row.quiz.toFixed(1)}</td>
                  <td className="py-2.5 px-2.5 text-right font-mono">{row.assignment.toFixed(1)}</td>
                  <td className="py-2.5 px-2.5 text-right font-mono">{row.uts.toFixed(1)}</td>
                  <td className="py-2.5 px-2.5 text-right font-mono">{row.uas.toFixed(1)}</td>
                  <td className="py-2.5 px-3 text-right font-mono font-extrabold text-[#0F172A]">
                    {row.final_score.toFixed(2)}
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <span
                      className={`inline-block min-w-[34px] px-2 py-0.5 rounded-lg border text-xs font-extrabold ${letterBadgeColor(
                        row.letter_grade
                      )}`}
                    >
                      {row.letter_grade}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* CPMK Attainment Section */}
      {cpmkRows.length > 0 && (
        <div className="lms-card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-[#0D9488]" />
            <h2 className="text-sm font-bold text-[#0F172A]">
              Laporan Ketercapaian CPMK / Sub-CPMK
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {cpmkRows.map((c) => (
              <div
                key={c.outcome_id}
                className="p-4 rounded-xl bg-[#F4F7FA] border border-[#E8EEF4] space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-0.5 rounded-lg bg-[#0D253F] text-white text-[11px] font-bold">
                    {c.code}
                  </span>
                  <span className="text-xs font-extrabold text-[#0D9488]">
                    Rata-rata {c.average_score.toFixed(1)}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{c.description}</p>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                    <span>Ketuntasan (≥ 65)</span>
                    <span className="font-bold text-slate-700">{c.mastery_rate}%</span>
                  </div>
                  <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0D9488]"
                      style={{ width: `${Math.min(100, c.mastery_rate)}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
