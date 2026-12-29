import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { computeClassGradebook, computeCpmkAttainment } from '@/lib/grades';
import { generateRecapWorkbook } from '@/lib/siakad-excel';
import {
  Assignment,
  AttendanceRecord,
  AttendanceSession,
  ClassEnrollment,
  CourseClass,
  GradeCategory,
  LearningOutcome,
  Quiz,
  QuizAttempt,
  Submission,
} from '@/types/lms';

export async function GET(request: NextRequest) {
  try {
    const classId = request.nextUrl.searchParams.get('classId');
    if (!classId) {
      return NextResponse.json({ error: 'classId wajib diisi.' }, { status: 400 });
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const [
      { data: clsData },
      { data: catData },
      { data: enrData },
      { data: sessData },
      { data: asgnData },
      { data: quizData },
      { data: loData },
    ] = await Promise.all([
      supabase.from('classes').select('*').eq('id', classId).single(),
      supabase.from('grade_categories').select('*').eq('class_id', classId).order('sort_order'),
      supabase
        .from('class_enrollments')
        .select('*, profiles(id, full_name, nim, email, role)')
        .eq('class_id', classId),
      supabase.from('attendance_sessions').select('*').eq('class_id', classId).order('meeting_number'),
      supabase.from('assignments').select('*').eq('class_id', classId),
      supabase.from('quizzes').select('*').eq('class_id', classId),
      supabase.from('learning_outcomes').select('*').eq('class_id', classId).order('code'),
    ]);

    if (!clsData) {
      return NextResponse.json({ error: 'Kelas tidak ditemukan.' }, { status: 404 });
    }

    const courseClass = clsData as CourseClass;
    const categories = (catData || []) as GradeCategory[];
    const enrollments = (enrData || []) as unknown as ClassEnrollment[];
    const sessions = (sessData || []) as AttendanceSession[];
    const assignments = (asgnData || []) as Assignment[];
    const quizzes = (quizData || []) as Quiz[];
    const outcomes = (loData || []) as LearningOutcome[];

    const sessIds = sessions.map((s) => s.id);
    const asgnIds = assignments.map((a) => a.id);
    const quizIds = quizzes.map((q) => q.id);
    const outcomeIds = outcomes.map((o) => o.id);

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
        outcomeIds.length
          ? supabase.from('assignment_outcomes').select('*').in('outcome_id', outcomeIds)
          : Promise.resolve({ data: [] }),
      ]);

    const records = (recData || []) as AttendanceRecord[];
    const submissions = (subData || []) as Submission[];
    const quizAttempts = (attData || []) as QuizAttempt[];

    const gradeRows = computeClassGradebook({
      courseClass,
      categories,
      enrollments,
      sessions,
      records,
      assignments,
      submissions,
      quizzes,
      quizAttempts,
    });

    const cpmkRows = computeCpmkAttainment({
      outcomes,
      mappings: (mapData || []) as Array<{
        assignment_id: string | null;
        quiz_id: string | null;
        outcome_id: string;
      }>,
      assignments,
      submissions,
      quizzes,
      quizAttempts,
      studentIds: enrollments.map((e) => e.student_id),
    });

    const buf = await generateRecapWorkbook({
      courseClass,
      sessions,
      records,
      gradeRows,
      cpmkRows,
    });

    const safeName = `Rekap_Absensi_CPMK_${courseClass.course_code}_${courseClass.class_group}.xlsx`.replace(
      /[^a-zA-Z0-9._-]/g,
      '_'
    );

    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${safeName}"`,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal mengekspor rekap.' },
      { status: 500 }
    );
  }
}
