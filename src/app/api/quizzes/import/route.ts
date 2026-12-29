import { NextRequest, NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import { createClient } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const quizId = String(formData.get('quiz_id') || '');

    if (!file || !quizId) {
      return NextResponse.json(
        { error: 'File Excel dan quiz_id wajib disediakan.' },
        { status: 400 }
      );
    }

    const { data: quiz } = await supabase
      .from('quizzes')
      .select('id, class_id')
      .eq('id', quizId)
      .single();

    if (!quiz) {
      return NextResponse.json(
        { error: 'Quiz tidak ditemukan atau akses ditolak.' },
        { status: 404 }
      );
    }

    // Load CPMK codes for optional mapping
    const { data: outcomes } = await supabase
      .from('learning_outcomes')
      .select('id, code')
      .eq('class_id', quiz.class_id);

    const outcomeByCode = new Map<string, string>();
    (outcomes || []).forEach((o: { id: string; code: string }) => {
      outcomeByCode.set(o.code.trim().toUpperCase(), o.id);
    });

    const buf = await file.arrayBuffer();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf);
    const sheet = wb.worksheets[0];

    if (!sheet) {
      return NextResponse.json(
        { error: 'Worksheet soal tidak ditemukan.' },
        { status: 400 }
      );
    }

    const questionsToInsert: Array<{
      quiz_id: string;
      question_text: string;
      options_json: Record<string, string>;
      correct_option: string;
      points: number;
      outcome_id: string | null;
      sort_order: number;
    }> = [];

    for (let r = 2; r <= sheet.rowCount; r++) {
      const row = sheet.getRow(r);
      const qText = String(row.getCell(2).value ?? '').trim();
      if (!qText) continue;

      const options: Record<string, string> = {};
      const optA = String(row.getCell(3).value ?? '').trim();
      const optB = String(row.getCell(4).value ?? '').trim();
      const optC = String(row.getCell(5).value ?? '').trim();
      const optD = String(row.getCell(6).value ?? '').trim();
      const optE = String(row.getCell(7).value ?? '').trim();
      if (optA) options.A = optA;
      if (optB) options.B = optB;
      if (optC) options.C = optC;
      if (optD) options.D = optD;
      if (optE) options.E = optE;

      const rawKey = String(row.getCell(8).value ?? 'A')
        .trim()
        .toUpperCase()
        .charAt(0);
      const correctOption = ['A', 'B', 'C', 'D', 'E'].includes(rawKey)
        ? rawKey
        : 'A';
      const points = Number(row.getCell(9).value ?? 10) || 10;
      const cpmkCode = String(row.getCell(10).value ?? '')
        .trim()
        .toUpperCase();
      const outcomeId = cpmkCode ? outcomeByCode.get(cpmkCode) || null : null;

      questionsToInsert.push({
        quiz_id: quizId,
        question_text: qText,
        options_json: options,
        correct_option: correctOption,
        points,
        outcome_id: outcomeId,
        sort_order: Number(row.getCell(1).value ?? questionsToInsert.length + 1) || questionsToInsert.length + 1,
      });
    }

    if (!questionsToInsert.length) {
      return NextResponse.json(
        { error: 'Tidak ada soal valid ditemukan. Pastikan mengikuti format template.' },
        { status: 400 }
      );
    }

    const { error: insertErr } = await supabase
      .from('quiz_questions')
      .insert(questionsToInsert);

    if (insertErr) {
      return NextResponse.json({ error: insertErr.message }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      imported_count: questionsToInsert.length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal mengimpor soal quiz.' },
      { status: 500 }
    );
  }
}
