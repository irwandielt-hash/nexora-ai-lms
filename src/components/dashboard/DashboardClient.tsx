'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Assignment,
  AttendanceRecord,
  AttendanceSession,
  ClassEnrollment,
  CourseClass,
  Material,
  McpAuditLog,
  Profile,
  Quiz,
  QuizAttempt,
  StudentGradeRow,
  Submission,
} from '@/types/lms';
import {
  ArrowUpRight,
  BookOpen,
  Bot,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileSpreadsheet,
  FileText,
  Filter,
  HelpCircle,
  Sparkles,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';

export interface DashboardGradeRow extends StudentGradeRow {
  class_id: string;
  course_code: string;
  class_name: string;
}

export interface DashboardData {
  profile: Profile;
  classes: CourseClass[];
  enrollments: ClassEnrollment[];
  materials: Material[];
  sessions: AttendanceSession[];
  records: AttendanceRecord[];
  assignments: Assignment[];
  submissions: Submission[];
  quizzes: Quiz[];
  quizAttempts: QuizAttempt[];
  mcpLogs: McpAuditLog[];
  gradeRows: DashboardGradeRow[];
}

function formatRelativeTime(iso: string) {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  if (mins < 60) return `${mins} mnt lalu`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} jam lalu`;
  const days = Math.floor(hrs / 24);
  return `${days} hari lalu`;
}

function formatDueBadge(iso: string | null) {
  if (!iso) return 'Fleksibel';
  const diffDays = Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000);
  if (diffDays < 0) return 'Selesai';
  if (diffDays === 0) return 'Hari ini';
  if (diffDays === 1) return 'Besok';
  return `${diffDays} hari lagi`;
}

export default function DashboardClient({ data }: { data: DashboardData }) {
  const { profile, classes, enrollments, materials, sessions, records, assignments, submissions, quizzes, mcpLogs, gradeRows } = data;
  const isLecturer = profile.role === 'lecturer';

  const semesters = useMemo(() => {
    const s = Array.from(new Set(classes.map((c) => c.semester)));
    return s.length ? s : ['20261'];
  }, [classes]);

  const [selectedSemester, setSelectedSemester] = useState<string>(semesters[0]);
  const [selectedClassId, setSelectedClassId] = useState<string>('all');

  const filteredClasses = useMemo(
    () =>
      classes.filter(
        (c) =>
          c.semester === selectedSemester &&
          (selectedClassId === 'all' || c.id === selectedClassId)
      ),
    [classes, selectedSemester, selectedClassId]
  );

  const classIdSet = useMemo(() => new Set(filteredClasses.map((c) => c.id)), [filteredClasses]);
  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);
  const assignMap = useMemo(() => new Map(assignments.map((a) => [a.id, a])), [assignments]);
  const studentNameMap = useMemo(() => {
    const m = new Map<string, string>();
    enrollments.forEach((e) => {
      if (e.profiles?.full_name) m.set(e.student_id, e.profiles.full_name);
    });
    return m;
  }, [enrollments]);

  const fEnrollments = enrollments.filter((e) => classIdSet.has(e.class_id));
  const fMaterials = materials.filter((m) => classIdSet.has(m.class_id));
  const fSessions = sessions.filter((s) => classIdSet.has(s.class_id));
  const fAssignments = assignments.filter((a) => classIdSet.has(a.class_id));
  const fAssignIds = new Set(fAssignments.map((a) => a.id));
  const fSubmissions = submissions.filter((s) => fAssignIds.has(s.assignment_id));
  const fQuizzes = quizzes.filter((q) => classIdSet.has(q.class_id));
  const fGradeRows = gradeRows.filter((g) => classIdSet.has(g.class_id));

  // KPIs
  const uniqueStudents = new Set(fEnrollments.map((e) => e.student_id)).size;
  const activeAssignments = fAssignments.filter((a) => a.status === 'published');
  const pendingReviewSubs = fSubmissions.filter((s) => s.grading_status === 'pending');
  const aiDraftSubs = fSubmissions.filter((s) => s.grading_status === 'ai_draft');
  const publishedSubs = fSubmissions.filter((s) => s.grading_status === 'published');
  const draftMaterials = fMaterials.filter((m) => m.status === 'draft');

  // Target RPS & SIAKAD Completion %
  const targetMeetings = Math.max(16, filteredClasses.length * 16);
  const completedRps = fMaterials.length;
  const rpsProgressPct = Math.min(100, Math.round((completedRps / targetMeetings) * 100));

  const avgClassScore =
    fGradeRows.length > 0
      ? Number(
          (
            fGradeRows.reduce((acc, r) => acc + r.final_score, 0) /
            fGradeRows.length
          ).toFixed(1)
        )
      : 0;

  const highestScore =
    fGradeRows.length > 0
      ? Math.max(...fGradeRows.map((r) => r.final_score))
      : 0;

  // Grade Distribution for Donut Chart
  const gradeBuckets = useMemo(() => {
    const b = { A: 0, B: 0, C: 0, D: 0 };
    fGradeRows.forEach((r) => {
      if (r.letter_grade.startsWith('A')) b.A += 1;
      else if (r.letter_grade.startsWith('B')) b.B += 1;
      else if (r.letter_grade.startsWith('C')) b.C += 1;
      else b.D += 1;
    });
    const total = Math.max(1, fGradeRows.length);
    const passCount = b.A + b.B + b.C;
    return {
      ...b,
      total: fGradeRows.length,
      passRate: Math.round((passCount / total) * 1000) / 10,
      segments: [
        { label: 'Nilai A / A-', count: b.A, pct: Math.round((b.A / total) * 100), color: '#0D9488' },
        { label: 'Nilai B+ / B / B-', count: b.B, pct: Math.round((b.B / total) * 100), color: '#3B82C4' },
        { label: 'Nilai C+ / C', count: b.C, pct: Math.round((b.C / total) * 100), color: '#F05A3F' },
        { label: 'Nilai D / E / T', count: b.D, pct: Math.round((b.D / total) * 100), color: '#CBD5E1' },
      ],
    };
  }, [fGradeRows]);

  // Top Student Leaderboard (deduped by student average across visible classes)
  const topStudents = useMemo(() => {
    const map = new Map<string, { name: string; nim: string; sum: number; count: number; letter: string }>();
    fGradeRows.forEach((r) => {
      const existing = map.get(r.student_id);
      if (existing) {
        existing.sum += r.final_score;
        existing.count += 1;
      } else {
        map.set(r.student_id, {
          name: r.full_name,
          nim: r.nim,
          sum: r.final_score,
          count: 1,
          letter: r.letter_grade,
        });
      }
    });
    return Array.from(map.values())
      .map((item) => ({
        ...item,
        avg: Number((item.sum / item.count).toFixed(1)),
      }))
      .sort((a, b) => b.avg - a.avg)
      .slice(0, 5);
  }, [fGradeRows]);

  // Meeting Bar Chart Data (P1..P12)
  const meetingBars = useMemo(() => {
    const sessIdsByMeeting = new Map<number, string[]>();
    fSessions.forEach((s) => {
      const list = sessIdsByMeeting.get(s.meeting_number) || [];
      list.push(s.id);
      sessIdsByMeeting.set(s.meeting_number, list);
    });
    return Array.from({ length: 10 }, (_, idx) => {
      const m = idx + 1;
      const sIds = sessIdsByMeeting.get(m) || [];
      if (!sIds.length) {
        const hasMat = fMaterials.some((mat) => mat.meeting_number === m);
        return { label: `P${m}`, value: hasMat ? 42 : 18, active: false };
      }
      const recs = records.filter((r) => sIds.includes(r.session_id));
      const present = recs.filter((r) => r.status === 'H').length;
      const pct = recs.length ? Math.round((present / recs.length) * 100) : 70;
      return { label: `P${m}`, value: pct, active: true };
    });
  }, [fSessions, fMaterials, records]);

  // Upcoming Deadlines & Quizzes
  const upcomingItems = useMemo(() => {
    const items: Array<{
      id: string;
      badge: string;
      title: string;
      subtitle: string;
      href: string;
      kind: 'assignment' | 'quiz';
    }> = [];

    activeAssignments.slice(0, 3).forEach((a) => {
      const cls = classMap.get(a.class_id);
      items.push({
        id: a.id,
        badge: formatDueBadge(a.due_date),
        title: a.title,
        subtitle: `${cls?.course_code || ''} • ${cls?.name || ''}`,
        href: '/assignments',
        kind: 'assignment',
      });
    });

    fQuizzes
      .filter((q) => q.status === 'published')
      .slice(0, 2)
      .forEach((q) => {
        const cls = classMap.get(q.class_id);
        items.push({
          id: q.id,
          badge: `${q.duration_minutes} mnt`,
          title: q.title,
          subtitle: `${cls?.course_code || ''} • Quiz Pilihan Ganda`,
          href: '/quizzes',
          kind: 'quiz',
        });
      });

    return items.slice(0, 4);
  }, [activeAssignments, fQuizzes, classMap]);

  // Horizontal Activity Timeline (MCP Audit Logs + Submissions)
  const timelineEvents = useMemo(() => {
    const list: Array<{
      id: string;
      title: string;
      subtitle: string;
      time: string;
      color: string;
      icon: 'mcp' | 'grade' | 'doc' | 'att' | 'sheet';
    }> = [];

    mcpLogs.slice(0, 5).forEach((log) => {
      const toolLabels: Record<string, { title: string; color: string; icon: 'mcp' | 'grade' | 'doc' | 'att' | 'sheet' }> = {
        grade_submission_by_rubric: { title: 'AI Draft Rubrik', color: '#0D9488', icon: 'grade' },
        read_drive_submission: { title: 'Baca Tugas Drive', color: '#1B3A5C', icon: 'doc' },
        create_material: { title: 'Materi RPS MCP', color: '#F05A3F', icon: 'mcp' },
        record_attendance: { title: 'Absensi Tercatat', color: '#10A39A', icon: 'att' },
        get_class_gradebook: { title: 'Rekap SIAKAD', color: '#0D253F', icon: 'sheet' },
      };
      const meta = toolLabels[log.tool_name] || {
        title: log.tool_name,
        color: '#0D9488',
        icon: 'mcp' as const,
      };
      list.push({
        id: log.id,
        title: meta.title,
        subtitle: log.tool_name.replace(/_/g, ' '),
        time: formatRelativeTime(log.created_at),
        color: meta.color,
        icon: meta.icon,
      });
    });

    if (list.length < 5) {
      fSubmissions.slice(0, 5 - list.length).forEach((sub) => {
        const asgn = assignMap.get(sub.assignment_id);
        list.push({
          id: sub.id,
          title: sub.grading_status === 'published' ? 'Nilai Dipublikasikan' : 'Tugas Dikumpulkan',
          subtitle: asgn?.title?.slice(0, 24) || 'Tugas Drive',
          time: formatRelativeTime(sub.submitted_at),
          color: sub.grading_status === 'published' ? '#0D9488' : '#3B82C4',
          icon: 'doc',
        });
      });
    }

    return list.slice(0, 5);
  }, [mcpLogs, fSubmissions, assignMap]);

  // 5-Stage Chevron Pipeline (matching Deals Pipeline in image.png)
  const pipelineStages = [
    {
      title: 'Materi Draft',
      countLabel: `${draftMaterials.length} Materi`,
      metric: `${fMaterials.length} Total RPS`,
      bg: '#10A39A',
      href: '/classes',
      items: draftMaterials.slice(0, 3).map((m) => ({
        id: m.id,
        title: m.title_id,
        sub: `Pertemuan ${m.meeting_number} • ${classMap.get(m.class_id)?.course_code || ''}`,
        badge: `P${m.meeting_number}`,
      })),
    },
    {
      title: 'Tugas Aktif',
      countLabel: `${activeAssignments.length} Tugas`,
      metric: `${fQuizzes.length} Quiz Aktif`,
      bg: '#3B82C4',
      href: '/assignments',
      items: activeAssignments.slice(0, 3).map((a) => ({
        id: a.id,
        title: a.title,
        sub: `${classMap.get(a.class_id)?.course_code || ''} • ${formatDueBadge(a.due_date)}`,
        badge: 'TG',
      })),
    },
    {
      title: 'Belum Dinilai',
      countLabel: `${pendingReviewSubs.length} Kiriman`,
      metric: 'Menunggu Rubrik',
      bg: '#1B3A5C',
      href: '/assignments',
      items: pendingReviewSubs.slice(0, 3).map((s) => ({
        id: s.id,
        title: studentNameMap.get(s.student_id) || 'Mahasiswa',
        sub: assignMap.get(s.assignment_id)?.title || 'Tugas',
        badge: 'PD',
      })),
    },
    {
      title: 'AI Draft (MCP)',
      countLabel: `${aiDraftSubs.length} Draft AI`,
      metric: 'Siap Ditinjau',
      bg: '#E85A3F',
      href: '/assignments',
      items: aiDraftSubs.slice(0, 3).map((s) => ({
        id: s.id,
        title: studentNameMap.get(s.student_id) || 'Mahasiswa',
        sub: `Skor AI: ${s.total_score ?? 0} • ${assignMap.get(s.assignment_id)?.title?.slice(0, 18) || ''}`,
        badge: 'AI',
      })),
    },
    {
      title: 'Siap SIAKAD',
      countLabel: `${publishedSubs.length} Dinilai`,
      metric: `${filteredClasses.length} Kelas Aktif`,
      bg: '#0F9D8E',
      href: '/gradebook',
      items: filteredClasses.slice(0, 3).map((c) => ({
        id: c.id,
        title: `${c.course_code} ${c.name}`,
        sub: `Kelas ${c.class_group} • Sem ${c.semester}`,
        badge: c.class_group,
      })),
    },
  ];

  // Donut SVG stroke-dasharray calculation
  const donutRadius = 46;
  const donutCircumference = 2 * Math.PI * donutRadius;
  let cumulativeOffset = 0;

  // Semi-circle gauge SVG calculation
  const gaugeRadius = 64;
  const gaugeArc = Math.PI * gaugeRadius;
  const gaugeFill = (rpsProgressPct / 100) * gaugeArc;

  // KPI 4 circular ring
  const kpiRingR = 20;
  const kpiRingC = 2 * Math.PI * kpiRingR;

  const firstName = profile.full_name.split(',')[0];

  return (
    <div className="space-y-5">
      {/* Greeting Header Row matching image.png */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] sm:text-[25px] font-bold text-[#0F172A] tracking-tight">
            Selamat datang kembali, {firstName}! 👋
          </h1>
          <p className="text-[13px] text-[#64748B] mt-0.5">
            {isLecturer
              ? 'Ringkasan perkuliahan, penilaian rubrik AI MCP, dan kesiapan ekspor SIAKAD hari ini.'
              : 'Pantau materi RPS dwibahasa, kehadiran, tugas Google Drive, dan nilai Anda.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-[#E8EEF4] rounded-xl text-xs font-semibold text-slate-700 shadow-2xs">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={selectedSemester}
              onChange={(e) => setSelectedSemester(e.target.value)}
              className="bg-transparent focus:outline-none cursor-pointer pr-1"
            >
              {semesters.map((sem) => (
                <option key={sem} value={sem}>
                  Semester {sem}
                </option>
              ))}
            </select>
          </div>

          <div className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-[#E8EEF4] rounded-xl text-xs font-semibold text-slate-700 shadow-2xs">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="bg-transparent focus:outline-none cursor-pointer max-w-[170px]"
            >
              <option value="all">Semua Kelas ({classes.length})</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.course_code} - {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* ROW 1: 4 KPI Stat Cards matching image.png */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Teal Circle */}
        <div className="lms-card lms-card-hover p-5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-[#0D9488] text-white flex items-center justify-center shrink-0 shadow-sm shadow-teal-900/15">
            <Users className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#64748B]">
              {isLecturer ? 'Total Mahasiswa' : 'Kelas Diikuti'}
            </p>
            <p className="text-2xl font-bold text-[#0F172A] leading-tight mt-0.5">
              {isLecturer ? uniqueStudents : filteredClasses.length}
            </p>
            <p className="text-[11px] font-semibold text-emerald-600 mt-1 flex items-center gap-1">
              <span>↑ {fEnrollments.length}</span>
              <span className="text-slate-400 font-normal">entri KRS aktif</span>
            </p>
          </div>
        </div>

        {/* Card 2: Dark Navy Circle */}
        <div className="lms-card lms-card-hover p-5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-[#1B3A5C] text-white flex items-center justify-center shrink-0 shadow-sm shadow-slate-900/15">
            <BookOpen className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#64748B]">Tugas &amp; Quiz Aktif</p>
            <p className="text-2xl font-bold text-[#0F172A] leading-tight mt-0.5">
              {activeAssignments.length + fQuizzes.length}
            </p>
            <p className="text-[11px] font-semibold text-emerald-600 mt-1 flex items-center gap-1">
              <span>↑ {activeAssignments.length} tugas</span>
              <span className="text-slate-400 font-normal">• {fQuizzes.length} quiz</span>
            </p>
          </div>
        </div>

        {/* Card 3: Coral Circle */}
        <div className="lms-card lms-card-hover p-5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-[#F05A3F] text-white flex items-center justify-center shrink-0 shadow-sm shadow-orange-900/15">
            <ClipboardCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#64748B]">
              {isLecturer ? 'Antrean Penilaian' : 'Rata-rata Nilai'}
            </p>
            <p className="text-2xl font-bold text-[#0F172A] leading-tight mt-0.5">
              {isLecturer
                ? pendingReviewSubs.length + aiDraftSubs.length
                : avgClassScore.toFixed(1)}
            </p>
            <p className="text-[11px] font-semibold text-[#F05A3F] mt-1 flex items-center gap-1">
              <span>
                {isLecturer
                  ? `${aiDraftSubs.length} AI Draft MCP`
                  : `Kelulusan ${gradeBuckets.passRate}%`}
              </span>
              <span className="text-slate-400 font-normal">
                {isLecturer ? `• ${pendingReviewSubs.length} baru` : '• 6 komponen'}
              </span>
            </p>
          </div>
        </div>

        {/* Card 4: Teal Circle + Mini Donut Ring */}
        <div className="lms-card lms-card-hover p-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-full bg-[#0D9488] text-white flex items-center justify-center shrink-0 shadow-sm shadow-teal-900/15">
              <Target className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#64748B]">Kelengkapan RPS</p>
              <p className="text-2xl font-bold text-[#0F172A] leading-tight mt-0.5">
                {rpsProgressPct}%
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                {completedRps} / {targetMeetings} pertemuan
              </p>
            </div>
          </div>

          <svg width="52" height="52" viewBox="0 0 52 52" className="shrink-0 -rotate-90">
            <circle
              cx="26"
              cy="26"
              r={kpiRingR}
              fill="none"
              stroke="#E2E8F0"
              strokeWidth="5"
            />
            <circle
              cx="26"
              cy="26"
              r={kpiRingR}
              fill="none"
              stroke="#0D9488"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={kpiRingC}
              strokeDashoffset={kpiRingC - (rpsProgressPct / 100) * kpiRingC}
            />
          </svg>
        </div>
      </div>

      {/* ROW 2: 5-Stage Chevron Pipeline (Left 8 cols) + Semi-Circle Gauge & Bars (Right 4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left: Academic & Grading Pipeline (Matches Deals Pipeline) */}
        <div className="lms-card p-5 xl:col-span-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[15px] font-bold text-[#0F172A]">
              Alur Perkuliahan &amp; Penilaian
            </h2>
            <Link
              href="/assignments"
              className="text-xs font-semibold text-[#0D9488] hover:underline flex items-center gap-1"
            >
              <span>Lihat Semua</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {pipelineStages.map((stage, idx) => (
              <div key={stage.title} className="flex flex-col">
                {/* Chevron Header */}
                <div
                  className={`px-3.5 py-2.5 text-white ${
                    idx === 0 ? 'chevron-stage-first' : 'chevron-stage pl-5'
                  }`}
                  style={{ backgroundColor: stage.bg }}
                >
                  <p className="text-xs font-bold truncate">{stage.title}</p>
                  <p className="text-[10.5px] text-white/85 truncate">{stage.countLabel}</p>
                </div>

                {/* Metric Subheader */}
                <div className="px-2 py-2 border-b border-slate-100">
                  <p className="text-xs font-bold text-slate-800">{stage.metric}</p>
                </div>

                {/* Item Cards */}
                <div className="space-y-2 pt-2.5 flex-1">
                  {stage.items.length === 0 ? (
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-[11px] text-slate-400 text-center">
                      Belum ada item
                    </div>
                  ) : (
                    stage.items.map((item) => (
                      <Link
                        key={item.id}
                        href={stage.href}
                        className="flex items-start gap-2 p-2 rounded-xl hover:bg-[#F4F7FA] border border-transparent hover:border-[#E8EEF4] transition group"
                      >
                        <div
                          className="w-6 h-6 rounded-full text-white text-[9.5px] font-bold flex items-center justify-center shrink-0 mt-0.5"
                          style={{ backgroundColor: stage.bg }}
                        >
                          {item.badge}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11.5px] font-semibold text-slate-800 truncate group-hover:text-[#0D9488]">
                            {item.title}
                          </p>
                          <p className="text-[10.5px] text-slate-400 truncate">
                            {item.sub}
                          </p>
                        </div>
                      </Link>
                    ))
                  )}
                </div>

                <Link
                  href={stage.href}
                  className="text-[11px] font-medium text-slate-400 hover:text-[#0D9488] px-2 pt-2"
                >
                  Kelola modul →
                </Link>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Semester Target Progress (Semi-Circle Gauge + Meeting Bars) */}
        <div className="lms-card p-5 xl:col-span-4 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[15px] font-bold text-[#0F172A]">
              Progres Target Semester
            </h2>
            <Link
              href="/gradebook"
              className="text-xs font-semibold text-[#0D9488] hover:underline"
            >
              Lihat Laporan
            </Link>
          </div>

          <div className="flex items-center justify-between gap-3 my-1">
            <div className="space-y-2.5">
              <div>
                <p className="text-[11px] text-slate-400">Target Pertemuan</p>
                <p className="text-lg font-bold text-[#0F172A]">
                  {targetMeetings} Sesi
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Materi Terisi</p>
                <p className="text-sm font-bold text-[#0D9488]">
                  {completedRps} Pertemuan
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Tersisa</p>
                <p className="text-sm font-bold text-[#F05A3F]">
                  {Math.max(0, targetMeetings - completedRps)} Pertemuan
                </p>
              </div>
            </div>

            {/* Semi-Circle Arc Gauge */}
            <div className="relative flex flex-col items-center">
              <svg width="156" height="92" viewBox="0 0 156 92">
                <path
                  d="M 14 78 A 64 64 0 0 1 142 78"
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="12"
                  strokeLinecap="round"
                />
                <path
                  d="M 14 78 A 64 64 0 0 1 142 78"
                  fill="none"
                  stroke="#0D9488"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={`${gaugeFill} ${gaugeArc}`}
                />
              </svg>
              <div className="absolute bottom-1 text-center">
                <p className="text-2xl font-extrabold text-[#0F172A] leading-none">
                  {rpsProgressPct}%
                </p>
                <p className="text-[10.5px] text-slate-400 mt-0.5">
                  target RPS
                </p>
              </div>
            </div>
          </div>

          {/* Meeting Attendance Bar Chart */}
          <div className="mt-4 pt-3 border-t border-slate-100">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10.5px] font-medium text-slate-400">
                Kehadiran per Pertemuan (%)
              </span>
              <span className="text-[10px] font-semibold text-[#0D9488]">
                Target 80%
              </span>
            </div>
            <div className="relative h-20 flex items-end justify-between gap-1.5 pt-2">
              <div className="absolute left-0 right-0 top-[24%] border-t border-dashed border-[#0D9488]/40 pointer-events-none" />
              {meetingBars.map((bar) => (
                <div
                  key={bar.label}
                  className="flex-1 flex flex-col items-center gap-1 h-full justify-end"
                >
                  <div
                    className="w-full rounded-t-md transition-all"
                    style={{
                      height: `${Math.max(12, Math.min(100, bar.value))}%`,
                      backgroundColor: bar.active ? '#0D9488' : '#E2E8F0',
                    }}
                    title={`${bar.label}: ${bar.value}%`}
                  />
                  <span className="text-[9.5px] text-slate-400 font-medium">
                    {bar.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ROW 3: 3-Column Analytical Cards matching image.png */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Card 1: Grade Distribution Donut (Matches Leads Overview) */}
        <div className="lms-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[15px] font-bold text-[#0F172A]">
              Distribusi Nilai SIAKAD
            </h2>
            <Link
              href="/gradebook"
              className="text-xs font-semibold text-[#0D9488] hover:underline"
            >
              Lihat Semua
            </Link>
          </div>

          <div className="flex items-center gap-5 my-1">
            <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
              <svg width="128" height="128" viewBox="0 0 128 128" className="-rotate-90">
                <circle
                  cx="64"
                  cy="64"
                  r={donutRadius}
                  fill="none"
                  stroke="#F1F5F9"
                  strokeWidth="15"
                />
                {gradeBuckets.segments.map((seg) => {
                  const len = (seg.pct / 100) * donutCircumference;
                  const dashOffset = -cumulativeOffset;
                  cumulativeOffset += len;
                  if (len <= 0) return null;
                  return (
                    <circle
                      key={seg.label}
                      cx="64"
                      cy="64"
                      r={donutRadius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="15"
                      strokeDasharray={`${len} ${donutCircumference - len}`}
                      strokeDashoffset={dashOffset}
                    />
                  );
                })}
              </svg>
              <div className="absolute text-center">
                <p className="text-xl font-extrabold text-[#0F172A] leading-tight">
                  {gradeBuckets.total}
                </p>
                <p className="text-[10px] text-slate-400">Total Entri</p>
              </div>
            </div>

            <div className="flex-1 space-y-2.5">
              {gradeBuckets.segments.map((seg) => (
                <div
                  key={seg.label}
                  className="flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="text-slate-600 truncate">{seg.label}</span>
                  </div>
                  <span className="font-bold text-slate-800 shrink-0 ml-2">
                    {seg.count}{' '}
                    <span className="text-slate-400 font-normal">({seg.pct}%)</span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
            <div>
              <p className="text-[11px] text-slate-400">Tingkat Kelulusan (≥ C)</p>
              <p className="text-lg font-extrabold text-[#0D9488]">
                {gradeBuckets.passRate}%
              </p>
            </div>
            <span className="text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full">
              ↑ Skala 10 Tingkat
            </span>
          </div>
        </div>

        {/* Card 2: Top Student Performance (Matches Team Performance) */}
        <div className="lms-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[15px] font-bold text-[#0F172A]">
              Performa Mahasiswa Teratas
            </h2>
            <Link
              href="/gradebook"
              className="text-xs font-semibold text-[#0D9488] hover:underline"
            >
              Rekap Nilai
            </Link>
          </div>

          <div className="space-y-3.5 flex-1">
            {topStudents.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">
                Belum ada data nilai mahasiswa.
              </p>
            ) : (
              topStudents.map((st, i) => {
                const avatarColors = ['#0D9488', '#3B82C4', '#1B3A5C', '#F05A3F', '#0F9D8E'];
                const initials = st.name
                  .split(' ')
                  .slice(0, 2)
                  .map((w) => w[0])
                  .join('')
                  .toUpperCase();
                return (
                  <div key={st.nim + i} className="flex items-center gap-3">
                    <div
                      className="w-8 h-8 rounded-full text-white text-[11px] font-bold flex items-center justify-center shrink-0"
                      style={{ backgroundColor: avatarColors[i % avatarColors.length] }}
                    >
                      {initials}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-semibold text-slate-800 truncate">
                          {st.name}
                        </span>
                        <span className="font-bold text-slate-900 ml-2 shrink-0">
                          {st.avg}{' '}
                          <span className="text-[#0D9488] font-bold">({st.letter})</span>
                        </span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#10A39A]"
                          style={{ width: `${Math.min(100, Math.max(8, st.avg))}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <Link
            href="/gradebook"
            className="mt-4 pt-3 border-t border-slate-100 text-center text-xs font-semibold text-[#0D9488] hover:underline"
          >
            Lihat Daftar Nilai Lengkap
          </Link>
        </div>

        {/* Card 3: Upcoming Deadlines & Quizzes (Matches Follow-up Reminders) */}
        <div className="lms-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[15px] font-bold text-[#0F172A]">
              Tenggat &amp; Jadwal Terdekat
            </h2>
            <Link
              href="/assignments"
              className="text-xs font-semibold text-[#0D9488] hover:underline"
            >
              Lihat Semua
            </Link>
          </div>

          <div className="space-y-3 flex-1">
            {upcomingItems.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">
                Tidak ada tenggat waktu mendatang.
              </p>
            ) : (
              upcomingItems.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl hover:bg-[#F4F7FA] transition border border-transparent hover:border-[#E8EEF4]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`text-[10.5px] font-bold px-2 py-1 rounded-lg shrink-0 ${
                        item.kind === 'assignment'
                          ? 'bg-orange-50 text-[#F05A3F]'
                          : 'bg-teal-50 text-[#0D9488]'
                      }`}
                    >
                      {item.badge}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 truncate">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>

                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      item.kind === 'assignment'
                        ? 'bg-orange-50 text-[#F05A3F]'
                        : 'bg-teal-50 text-[#0D9488]'
                    }`}
                  >
                    {item.kind === 'assignment' ? (
                      <FileText className="w-4 h-4" />
                    ) : (
                      <HelpCircle className="w-4 h-4" />
                    )}
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ROW 4: Horizontal Activity Timeline (Left 7 cols) + Trend Chart (Right 5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left: Activity Timeline (Matches Customer Activity Timeline) */}
        <div className="lms-card p-5 xl:col-span-7 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-[15px] font-bold text-[#0F172A]">
                Aktivitas Terbaru &amp; Log AI MCP
              </h2>
              <p className="text-[11.5px] text-slate-400 mt-0.5">
                Rekam jejak otomatis eksekusi tool Gemini / ChatGPT dan kiriman mahasiswa.
              </p>
            </div>
            <Link
              href={isLecturer ? '/mcp-settings' : '/assignments'}
              className="text-xs font-semibold text-[#0D9488] hover:underline"
            >
              Lihat Log
            </Link>
          </div>

          <div className="relative py-2">
            {/* Horizontal connecting line on desktop */}
            <div className="hidden sm:block absolute left-8 right-8 top-7 h-[2px] bg-slate-200/80 z-0" />
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 relative z-10">
              {timelineEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-col items-center text-center"
                >
                  <div
                    className="w-10 h-10 rounded-full text-white flex items-center justify-center shadow-sm ring-4 ring-white"
                    style={{ backgroundColor: ev.color }}
                  >
                    {ev.icon === 'grade' && <Sparkles className="w-4 h-4" />}
                    {ev.icon === 'doc' && <FileText className="w-4 h-4" />}
                    {ev.icon === 'mcp' && <Bot className="w-4 h-4" />}
                    {ev.icon === 'att' && <CheckCircle2 className="w-4 h-4" />}
                    {ev.icon === 'sheet' && <FileSpreadsheet className="w-4 h-4" />}
                  </div>
                  <p className="text-xs font-bold text-slate-800 mt-2.5 leading-snug">
                    {ev.title}
                  </p>
                  <p className="text-[10.5px] text-slate-500 mt-0.5 truncate max-w-full">
                    {ev.subtitle}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-1 flex items-center gap-1">
                    <Clock className="w-2.5 h-2.5" />
                    <span>{ev.time}</span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Class Grade Trend Forecast (Matches Revenue Forecast) */}
        <div className="lms-card p-5 xl:col-span-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[15px] font-bold text-[#0F172A]">
              Proyeksi Capaian Nilai
            </h2>
            <Link
              href="/gradebook"
              className="text-xs font-semibold text-[#0D9488] hover:underline"
            >
              Ekspor SIAKAD
            </Link>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
            <div className="space-y-3 sm:w-36 shrink-0">
              <div>
                <p className="text-[11px] text-slate-400">Rata-rata Kelas</p>
                <p className="text-2xl font-extrabold text-[#0F172A]">
                  {avgClassScore.toFixed(1)}
                </p>
                <p
                  className={`text-[11px] font-semibold flex items-center gap-1 mt-0.5 ${
                    avgClassScore >= 65 ? 'text-emerald-600' : 'text-[#0D9488]'
                  }`}
                >
                  <TrendingUp className="w-3 h-3" />
                  <span>
                    {avgClassScore >= 65
                      ? 'Stabil di atas target'
                      : 'Berjalan (sebagian komponen belum dinilai)'}
                  </span>
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Nilai Tertinggi</p>
                <p className="text-sm font-bold text-[#0D9488]">
                  {highestScore.toFixed(2)} (A)
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Target Kelulusan</p>
                <p className="text-sm font-bold text-slate-700">65.00 (B)</p>
              </div>
            </div>

            {/* Smooth Teal Area Trend SVG */}
            <div className="flex-1 relative">
              <div className="absolute right-1 top-0 bg-[#0D9488] text-white px-2.5 py-1 rounded-lg text-[10.5px] font-bold shadow-sm">
                {avgClassScore.toFixed(1)} Avg
              </div>
              <svg viewBox="0 0 260 120" className="w-full h-32">
                <defs>
                  <linearGradient id="tealArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10A39A" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#10A39A" stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                {/* Horizontal grid lines */}
                <line x1="10" y1="25" x2="250" y2="25" stroke="#E2E8F0" strokeDasharray="3 3" />
                <line x1="10" y1="60" x2="250" y2="60" stroke="#E2E8F0" strokeDasharray="3 3" />
                <line x1="10" y1="95" x2="250" y2="95" stroke="#E2E8F0" />

                {/* Area fill */}
                <path
                  d="M 15 88 L 60 72 L 105 64 L 150 48 L 195 54 L 245 34 L 245 95 L 15 95 Z"
                  fill="url(#tealArea)"
                />
                {/* Dashed trend line */}
                <path
                  d="M 15 88 L 60 72 L 105 64 L 150 48 L 195 54 L 245 34"
                  fill="none"
                  stroke="#0D9488"
                  strokeWidth="2.5"
                  strokeDasharray="5 4"
                />
                {/* Data nodes */}
                {[
                  [15, 88, 'P2'],
                  [60, 72, 'P4'],
                  [105, 64, 'Quiz'],
                  [150, 48, 'Tugas'],
                  [195, 54, 'UTS'],
                  [245, 34, 'Final'],
                ].map(([cx, cy, lbl]) => (
                  <g key={String(lbl)}>
                    <circle
                      cx={Number(cx)}
                      cy={Number(cy)}
                      r="4"
                      fill="#0D9488"
                      stroke="white"
                      strokeWidth="2"
                    />
                    <text
                      x={Number(cx)}
                      y="112"
                      textAnchor="middle"
                      fontSize="9"
                      fill="#94A3B8"
                    >
                      {lbl}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
