import { createClient } from '@/lib/supabase/server';
import { computeClassGradebook } from '@/lib/grades';
import DashboardClient, { DashboardData } from '@/components/dashboard/DashboardClient';
import {
  Assignment,
  AttendanceRecord,
  AttendanceSession,
  ClassEnrollment,
  CourseClass,
  GradeCategory,
  Material,
  McpAuditLog,
  Profile,
  Quiz,
  QuizAttempt,
  Submission,
} from '@/types/lms';

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: profileData } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user!.id)
    .single();

  const profile = profileData as Profile;

  const [
    { data: classesData },
    { data: enrollmentsData },
    { data: categoriesData },
    { data: materialsData },
    { data: sessionsData },
    { data: recordsData },
    { data: assignmentsData },
    { data: submissionsData },
    { data: quizzesData },
    { data: attemptsData },
    { data: mcpLogsData },
  ] = await Promise.all([
    supabase.from('classes').select('*').order('created_at', { ascending: true }),
    supabase
      .from('class_enrollments')
      .select('*, profiles(id, full_name, nim, email, role)'),
    supabase.from('grade_categories').select('*').order('sort_order'),
    supabase.from('materials').select('*').order('meeting_number'),
    supabase.from('attendance_sessions').select('*').order('meeting_number'),
    supabase.from('attendance_records').select('*'),
    supabase.from('assignments').select('*').order('due_date', { ascending: true }),
    supabase.from('submissions').select('*').order('submitted_at', { ascending: false }),
    supabase.from('quizzes').select('*').order('created_at', { ascending: false }),
    supabase.from('quiz_attempts').select('*'),
    profile.role === 'lecturer'
      ? supabase
          .from('mcp_audit_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(8)
      : Promise.resolve({ data: [] }),
  ]);

  const classes = (classesData || []) as CourseClass[];
  const enrollments = (enrollmentsData || []) as unknown as ClassEnrollment[];
  const categories = (categoriesData || []) as GradeCategory[];
  const materials = (materialsData || []) as Material[];
  const sessions = (sessionsData || []) as AttendanceSession[];
  const records = (recordsData || []) as AttendanceRecord[];
  const assignments = (assignmentsData || []) as Assignment[];
  const submissions = (submissionsData || []) as Submission[];
  const quizzes = (quizzesData || []) as Quiz[];
  const quizAttempts = (attemptsData || []) as QuizAttempt[];
  const mcpLogs = (mcpLogsData || []) as McpAuditLog[];

  // Compute live gradebook rows across all visible classes
  const allGradeRows = classes.flatMap((cls) => {
    const clsEnr = enrollments.filter((e) => e.class_id === cls.id);
    const clsCat = categories.filter((c) => c.class_id === cls.id);
    const clsSess = sessions.filter((s) => s.class_id === cls.id);
    const clsSessIds = new Set(clsSess.map((s) => s.id));
    const clsRec = records.filter((r) => clsSessIds.has(r.session_id));
    const clsAsgn = assignments.filter((a) => a.class_id === cls.id);
    const clsAsgnIds = new Set(clsAsgn.map((a) => a.id));
    const clsSub = submissions.filter((s) => clsAsgnIds.has(s.assignment_id));
    const clsQuiz = quizzes.filter((q) => q.class_id === cls.id);
    const clsQuizIds = new Set(clsQuiz.map((q) => q.id));
    const clsAtt = quizAttempts.filter((qa) => clsQuizIds.has(qa.quiz_id));

    return computeClassGradebook({
      courseClass: cls,
      categories: clsCat,
      enrollments: clsEnr,
      sessions: clsSess,
      records: clsRec,
      assignments: clsAsgn,
      submissions: clsSub,
      quizzes: clsQuiz,
      quizAttempts: clsAtt,
    }).map((r) => ({ ...r, class_id: cls.id, course_code: cls.course_code, class_name: cls.name }));
  });

  const data: DashboardData = {
    profile,
    classes,
    enrollments,
    materials,
    sessions,
    records,
    assignments,
    submissions,
    quizzes,
    quizAttempts,
    mcpLogs,
    gradeRows: allGradeRows,
  };

  return <DashboardClient data={data} />;
}
