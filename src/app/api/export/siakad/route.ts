import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { computeClassGradebook } from '@/lib/grades';
import { generateSiakadWorkbook } from '@/lib/siakad-excel';
import {
  Assignment,
  AttendanceRecord,
  AttendanceSession,
  ClassEnrollment,
  CourseClass,
  GradeCategory,
  Material,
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
      { data: matData },
      { data: enrData },
      { data: sessData },
      { data: asgnData },
      { data: quizData },
    ] = await Promise.all([
      supabase.from('classes').select('*').eq('id', classId).single(),
      supabase.from('grade_categories').select('*').eq('class_id', classId).order('sort_order'),
      supabase.from('materials').select('*').eq('class_id', classId).order('meeting_number'),
      supabase
        .from('class_enrollments')
        .select('*, profiles(id, full_name, nim, email, role)')
        .eq('class_id', classId),
      supabase.from('attendance_sessions').select('*').eq('class_id', classId).order('meeting_number'),
      supabase.from('assignments').select('*').eq('class_id', classId),
      supabase.from('quizzes').select('*').eq('class_id', classId),
    ]);

    if (!clsData) {
      return NextResponse.json({ error: 'Kelas tidak ditemukan.' }, { status: 404 });
    }

    const courseClass = clsData as CourseClass;
    const categories = (catData || []) as GradeCategory[];
    const materials = (matData || []) as Material[];
    const enrollments = (enrData || []) as unknown as ClassEnrollment[];
    const sessions = (sessData || []) as AttendanceSession[];
    const assignments = (asgnData || []) as Assignment[];
    const quizzes = (quizData || []) as Quiz[];

    const sessIds = sessions.map((s) => s.id);
    const asgnIds = assignments.map((a) => a.id);
    const quizIds = quizzes.map((q) => q.id);

    const [{ data: recData }, { data: subData }, { data: attData }] = await Promise.all([
      sessIds.length
        ? supabase.from('attendance_records').select('*').in('session_id', sessIds)
        : Promise.resolve({ data: [] }),
      asgnIds.length
        ? supabase.from('submissions').select('*').in('assignment_id', asgnIds)
        : Promise.resolve({ data: [] }),
      quizIds.length
        ? supabase.from('quiz_attempts').select('*').in('quiz_id', quizIds)
        : Promise.resolve({ data: [] }),
    ]);

    const gradeRows = computeClassGradebook({
      courseClass,
      categories,
      enrollments,
      sessions,
      records: (recData || []) as AttendanceRecord[],
      assignments,
      submissions: (subData || []) as Submission[],
      quizzes,
      quizAttempts: (attData || []) as QuizAttempt[],
    });

    const buf = await generateSiakadWorkbook({
      courseClass,
      materials,
      categories,
      gradeRows,
    });

    const safeName = `SIAKAD_${courseClass.course_code}_${courseClass.class_group}_${courseClass.semester}.xlsx`.replace(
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
      { error: err instanceof Error ? err.message : 'Gagal mengekspor file SIAKAD.' },
      { status: 500 }
    );
  }
}
