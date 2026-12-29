import { NextResponse } from 'next/server';
import { generateQuizTemplateWorkbook } from '@/lib/siakad-excel';

export async function GET() {
  const buf = await generateQuizTemplateWorkbook();
  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="template_bank_soal_quiz.xlsx"',
    },
  });
}
