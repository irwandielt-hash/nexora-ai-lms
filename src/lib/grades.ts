import {
  Assignment,
  AttendanceRecord,
  AttendanceSession,
  AttendanceWeights,
  ClassEnrollment,
  CourseClass,
  DEFAULT_ATTENDANCE_WEIGHTS,
  DEFAULT_GRADE_SCALE,
  GradeCategory,
  GradeScaleItem,
  LearningOutcome,
  Quiz,
  QuizAttempt,
  SiakadKey,
  StudentGradeRow,
  Submission,
} from '@/types/lms';

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function resolveLetterGrade(
  score: number,
  scale: GradeScaleItem[] = DEFAULT_GRADE_SCALE
): string {
  const s = Math.max(0, Math.min(100, round2(score)));
  const sorted = [...(scale && scale.length ? scale : DEFAULT_GRADE_SCALE)].sort(
    (a, b) => Number(b.min) - Number(a.min)
  );
  for (const item of sorted) {
    if (s >= Number(item.min)) {
      return item.letter;
    }
  }
  return 'T';
}

export function computeParticipatoryScore(
  studentId: string,
  sessions: AttendanceSession[],
  records: AttendanceRecord[],
  weights: AttendanceWeights = DEFAULT_ATTENDANCE_WEIGHTS,
  bonus = 0
): { score: number; counts: { H: number; I: number; S: number; A: number } } {
  const counts = { H: 0, I: 0, S: 0, A: 0 };
  if (!sessions.length) {
    return { score: Math.min(100, round2(bonus)), counts };
  }

  const w = { ...DEFAULT_ATTENDANCE_WEIGHTS, ...(weights || {}) };
  const recordBySession = new Map<string, AttendanceRecord>();
  for (const r of records) {
    if (r.student_id === studentId) {
      recordBySession.set(r.session_id, r);
    }
  }

  let earned = 0;
  for (const sess of sessions) {
    const rec = recordBySession.get(sess.id);
    const st = rec?.status ?? 'A';
    counts[st] += 1;
    earned += Number(w[st] ?? 0);
  }

  const baseScore = (earned / sessions.length) * 100;
  const total = Math.min(100, Math.max(0, baseScore + Number(bonus || 0)));
  return { score: round2(total), counts };
}

export function computeStudentQuizScore(
  studentId: string,
  quizzes: Quiz[],
  attempts: QuizAttempt[]
): number {
  if (!quizzes.length) return 0;

  let sum = 0;
  let counted = 0;
  for (const q of quizzes) {
    const studentAttempts = attempts
      .filter(
        (a) =>
          a.quiz_id === q.id &&
          a.student_id === studentId &&
          a.submitted_at !== null &&
          a.score !== null
      )
      .sort((a, b) => a.attempt_number - b.attempt_number);

    if (studentAttempts.length > 0) {
      const chosen =
        q.scoring_policy === 'latest'
          ? Number(studentAttempts[studentAttempts.length - 1].score ?? 0)
          : Math.max(...studentAttempts.map((a) => Number(a.score ?? 0)));
      sum += chosen;
      counted += 1;
    } else if (q.status !== 'draft') {
      counted += 1;
    }
  }

  return counted > 0 ? round2(sum / counted) : 0;
}

export function computeClassGradebook(params: {
  courseClass: CourseClass;
  categories: GradeCategory[];
  enrollments: ClassEnrollment[];
  sessions: AttendanceSession[];
  records: AttendanceRecord[];
  assignments: Assignment[];
  submissions: Submission[];
  quizzes: Quiz[];
  quizAttempts: QuizAttempt[];
}): StudentGradeRow[] {
  const {
    courseClass,
    categories,
    enrollments,
    sessions,
    records,
    assignments,
    submissions,
    quizzes,
    quizAttempts,
  } = params;

  const catById = new Map<string, GradeCategory>();
  const weightByKey: Record<SiakadKey, number> = {
    participatory: 0,
    project: 0,
    quiz: 0,
    assignment: 0,
    uts: 0,
    uas: 0,
  };

  for (const cat of categories) {
    catById.set(cat.id, cat);
    weightByKey[cat.siakad_key] = Number(cat.weight_percent || 0);
  }

  const activeAssignmentsByKey: Record<SiakadKey, Assignment[]> = {
    participatory: [],
    project: [],
    quiz: [],
    assignment: [],
    uts: [],
    uas: [],
  };

  for (const a of assignments) {
    if (a.status === 'draft') continue;
    const cat = catById.get(a.category_id);
    if (cat) {
      activeAssignmentsByKey[cat.siakad_key].push(a);
    }
  }

  const subMap = new Map<string, Submission>();
  for (const s of submissions) {
    subMap.set(`${s.assignment_id}:${s.student_id}`, s);
  }

  const avgAssignmentScore = (studentId: string, key: SiakadKey): number => {
    const list = activeAssignmentsByKey[key];
    if (!list.length) return 0;
    let total = 0;
    for (const a of list) {
      const sub = subMap.get(`${a.id}:${studentId}`);
      if (sub && sub.total_score !== null && sub.total_score !== undefined) {
        const normalized = (Number(sub.total_score) / Number(a.max_score || 100)) * 100;
        total += Math.min(100, Math.max(0, normalized));
      }
    }
    return round2(total / list.length);
  };

  const rows: StudentGradeRow[] = enrollments.map((enr) => {
    const studentId = enr.student_id;
    const profile = enr.profiles;
    const { score: participatory, counts } = computeParticipatoryScore(
      studentId,
      sessions,
      records,
      courseClass.attendance_weights_json,
      Number(enr.participation_bonus || 0)
    );
    const project = avgAssignmentScore(studentId, 'project');
    const quizScoreFromQuizzes = computeStudentQuizScore(
      studentId,
      quizzes,
      quizAttempts
    );
    const quizScoreFromAssignments = avgAssignmentScore(studentId, 'quiz');
    const quiz =
      quizzes.length > 0 ? quizScoreFromQuizzes : quizScoreFromAssignments;
    const assignment = avgAssignmentScore(studentId, 'assignment');
    const uts = avgAssignmentScore(studentId, 'uts');
    const uas = avgAssignmentScore(studentId, 'uas');

    const finalScore = round2(
      (participatory * weightByKey.participatory +
        project * weightByKey.project +
        quiz * weightByKey.quiz +
        assignment * weightByKey.assignment +
        uts * weightByKey.uts +
        uas * weightByKey.uas) /
        100
    );

    const letter = resolveLetterGrade(finalScore, courseClass.grade_scale_json);

    return {
      student_id: studentId,
      nim: profile?.nim || '-',
      full_name: profile?.full_name || 'Mahasiswa',
      idkrs: enr.idkrs || '',
      participatory,
      project,
      quiz,
      assignment,
      uts,
      uas,
      final_score: finalScore,
      letter_grade: letter,
      attendance_counts: counts,
    };
  });

  return rows.sort((a, b) => a.nim.localeCompare(b.nim, 'id'));
}

export interface CpmkAttainmentRow {
  outcome_id: string;
  code: string;
  description: string;
  linked_items: number;
  average_score: number;
  mastery_rate: number; // percentage of students >= 65
}

export function computeCpmkAttainment(params: {
  outcomes: LearningOutcome[];
  mappings: Array<{ assignment_id: string | null; quiz_id: string | null; outcome_id: string }>;
  assignments: Assignment[];
  submissions: Submission[];
  quizzes: Quiz[];
  quizAttempts: QuizAttempt[];
  studentIds: string[];
}): CpmkAttainmentRow[] {
  const { outcomes, mappings, assignments, submissions, quizzes, quizAttempts, studentIds } = params;
  const assignMap = new Map(assignments.map((a) => [a.id, a]));
  const quizMap = new Map(quizzes.map((q) => [q.id, q]));

  return outcomes.map((lo) => {
    const linked = mappings.filter((m) => m.outcome_id === lo.id);
    if (!linked.length || !studentIds.length) {
      return {
        outcome_id: lo.id,
        code: lo.code,
        description: lo.description,
        linked_items: linked.length,
        average_score: 0,
        mastery_rate: 0,
      };
    }

    const studentAverages: number[] = [];
    for (const sid of studentIds) {
      const scores: number[] = [];
      for (const m of linked) {
        if (m.assignment_id) {
          const a = assignMap.get(m.assignment_id);
          const sub = submissions.find(
            (s) => s.assignment_id === m.assignment_id && s.student_id === sid && s.total_score !== null
          );
          if (a && sub && sub.total_score !== null) {
            scores.push((Number(sub.total_score) / Number(a.max_score || 100)) * 100);
          }
        } else if (m.quiz_id) {
          const q = quizMap.get(m.quiz_id);
          if (q) {
            const att = quizAttempts.filter(
              (qa) => qa.quiz_id === q.id && qa.student_id === sid && qa.score !== null
            );
            if (att.length) {
              scores.push(Math.max(...att.map((x) => Number(x.score ?? 0))));
            }
          }
        }
      }
      if (scores.length) {
        studentAverages.push(scores.reduce((acc, v) => acc + v, 0) / scores.length);
      }
    }

    const avg =
      studentAverages.length > 0
        ? round2(studentAverages.reduce((acc, v) => acc + v, 0) / studentAverages.length)
        : 0;
    const passed = studentAverages.filter((s) => s >= 65).length;
    const masteryRate =
      studentAverages.length > 0 ? round2((passed / studentAverages.length) * 100) : 0;

    return {
      outcome_id: lo.id,
      code: lo.code,
      description: lo.description,
      linked_items: linked.length,
      average_score: avg,
      mastery_rate: masteryRate,
    };
  });
}
