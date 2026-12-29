import { NextResponse } from 'next/server';
import { generateStudentTemplateWorkbook } from '@/lib/siakad-excel';

export async function GET() {
  const buf = await generateStudentTemplateWorkbook();
  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="template_impor_mahasiswa.xlsx"',
    },
  });
}
