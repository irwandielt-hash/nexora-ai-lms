import ExcelJS from 'exceljs';
import {
  AttendanceRecord,
  AttendanceSession,
  CourseClass,
  DEFAULT_GRADE_SCALE,
  GradeCategory,
  Material,
  SiakadKey,
  StudentGradeRow,
} from '@/types/lms';
import { CpmkAttainmentRow } from '@/lib/grades';

const GREEN_HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF2E7D32' },
};

const RED_HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFC62828' },
};

const NAVY_HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF0D253F' },
};

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFD1D5DB' } },
  left: { style: 'thin', color: { argb: 'FFD1D5DB' } },
  bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } },
  right: { style: 'thin', color: { argb: 'FFD1D5DB' } },
};

function writeClassMetadataRows(sheet: ExcelJS.Worksheet, cls: CourseClass) {
  const meta: Array<[string, string]> = [
    ['KODE MK', cls.course_code],
    ['NAMA MK', cls.name],
    ['NAMA KELAS', cls.class_group],
    ['Program Studi', cls.study_program],
    ['Fakultas', cls.faculty],
    ['Semester', cls.semester],
    ['Nama Dosen', cls.lecturer_display_name],
  ];
  meta.forEach(([label, value], idx) => {
    const row = sheet.getRow(idx + 1);
    row.getCell(1).value = label;
    row.getCell(1).font = { bold: true, size: 10 };
    row.getCell(2).value = value;
    row.getCell(2).font = { size: 10 };
  });
}

/**
 * Generates an exact 4-sheet SIAKAD Excel workbook matching PRD Section 4.6:
 * 1. RPS
 * 2. Skala-Nilai
 * 3. Komponen
 * 4. Daftar-Nilai
 */
export async function generateSiakadWorkbook(params: {
  courseClass: CourseClass;
  materials: Material[];
  categories: GradeCategory[];
  gradeRows: StudentGradeRow[];
}): Promise<Buffer> {
  const { courseClass, materials, categories, gradeRows } = params;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Personal AI-Ready LMS (Nexora LMS)';
  wb.created = new Date();

  // =========================================================================
  // SHEET 1: RPS
  // =========================================================================
  const rpsSheet = wb.addWorksheet('RPS');
  writeClassMetadataRows(rpsSheet, courseClass);

  rpsSheet.getRow(9).values = ['Pertemuan', 'Materi Indonesia', 'Materi Inggris'];
  for (let col = 1; col <= 3; col++) {
    const cell = rpsSheet.getRow(9).getCell(col);
    cell.fill = GREEN_HEADER_FILL;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.alignment = { vertical: 'middle', horizontal: col === 1 ? 'center' : 'left' };
    cell.border = THIN_BORDER;
  }
  rpsSheet.getRow(9).height = 24;

  const matByMeeting = new Map<number, Material[]>();
  for (const m of materials) {
    const arr = matByMeeting.get(m.meeting_number) || [];
    arr.push(m);
    matByMeeting.set(m.meeting_number, arr);
  }

  for (let meeting = 1; meeting <= 16; meeting++) {
    const rowIdx = 9 + meeting; // Rows 10..25
    const items = matByMeeting.get(meeting) || [];
    const titleId = items.map((i) => i.title_id).filter(Boolean).join('; ');
    const titleEn = items.map((i) => i.title_en).filter(Boolean).join('; ');
    const row = rpsSheet.getRow(rowIdx);
    row.getCell(1).value = meeting;
    row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell(2).value = titleId || `Pertemuan ${meeting}`;
    row.getCell(3).value = titleEn || `Meeting ${meeting}`;
    for (let col = 1; col <= 3; col++) {
      row.getCell(col).border = THIN_BORDER;
      row.getCell(col).font = { size: 10 };
    }
  }
  rpsSheet.getColumn(1).width = 16;
  rpsSheet.getColumn(2).width = 48;
  rpsSheet.getColumn(3).width = 48;

  // =========================================================================
  // SHEET 2: Skala-Nilai
  // =========================================================================
  const scaleSheet = wb.addWorksheet('Skala-Nilai');
  scaleSheet.getCell('B1').value = 'SKALA NILAI';
  scaleSheet.getCell('B1').font = { bold: true, size: 13 };

  scaleSheet.getCell('A3').value = 'NO';
  scaleSheet.mergeCells('A3:A4');
  scaleSheet.getCell('B3').value = 'DERAJAT PENGUASAAN';
  scaleSheet.mergeCells('B3:C3');
  scaleSheet.getCell('B4').value = 'MULAI';
  scaleSheet.getCell('C4').value = 'SAMPAI';
  scaleSheet.getCell('D3').value = 'NILAI HURUF';
  scaleSheet.mergeCells('D3:D4');

  ['A3', 'A4', 'B3', 'C3', 'B4', 'C4', 'D3', 'D4'].forEach((addr) => {
    const cell = scaleSheet.getCell(addr);
    cell.fill = GREEN_HEADER_FILL;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = THIN_BORDER;
  });

  const scale = [...(courseClass.grade_scale_json?.length ? courseClass.grade_scale_json : DEFAULT_GRADE_SCALE)].sort(
    (a, b) => Number(a.min) - Number(b.min)
  );

  // Rows 6..15 (10 levels T..A)
  scale.slice(0, 10).forEach((item, idx) => {
    const r = scaleSheet.getRow(6 + idx);
    r.getCell(1).value = idx + 1;
    r.getCell(2).value = Number(item.min);
    r.getCell(3).value = Number(item.max);
    r.getCell(4).value = item.letter;

    r.getCell(1).alignment = { horizontal: 'center' };
    r.getCell(2).numFmt = '0.00';
    r.getCell(3).numFmt = '0.00';
    r.getCell(4).alignment = { horizontal: 'center' };
    r.getCell(4).font = { bold: true, size: 10 };

    for (let col = 1; col <= 4; col++) {
      r.getCell(col).border = THIN_BORDER;
    }
  });

  scaleSheet.getColumn(1).width = 8;
  scaleSheet.getColumn(2).width = 16;
  scaleSheet.getColumn(3).width = 16;
  scaleSheet.getColumn(4).width = 16;

  // =========================================================================
  // SHEET 3: Komponen
  // =========================================================================
  const compSheet = wb.addWorksheet('Komponen');
  writeClassMetadataRows(compSheet, courseClass);

  const compHeaderRow = compSheet.getRow(9);
  compHeaderRow.values = ['No.', 'Komponen', 'Bobot', 'Deskripsi Indonesia', 'Deskripsi Inggris'];
  compHeaderRow.height = 24;

  for (let col = 1; col <= 5; col++) {
    const cell = compHeaderRow.getCell(col);
    cell.fill = col <= 3 ? RED_HEADER_FILL : GREEN_HEADER_FILL;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.alignment = { vertical: 'middle', horizontal: col === 1 || col === 3 ? 'center' : 'left' };
    cell.border = THIN_BORDER;
  }

  const orderedKeys: Array<{ key: SiakadKey; defaultName: string }> = [
    { key: 'participatory', defaultName: 'Aktivitas Partisipatif' },
    { key: 'project', defaultName: 'Hasil Proyek' },
    { key: 'quiz', defaultName: 'Quiz' },
    { key: 'assignment', defaultName: 'Tugas' },
    { key: 'uts', defaultName: 'Ujian Tengah Semester (UTS)' },
    { key: 'uas', defaultName: 'Ujian Akhir Semester (UAS)' },
  ];

  const catMap = new Map(categories.map((c) => [c.siakad_key, c]));
  orderedKeys.forEach((def, idx) => {
    const cat = catMap.get(def.key);
    const r = compSheet.getRow(10 + idx); // Rows 10..15
    r.getCell(1).value = idx + 1;
    r.getCell(2).value = cat?.name || def.defaultName;
    r.getCell(3).value = Number(cat?.weight_percent ?? 0) / 100;
    r.getCell(3).numFmt = '0.00%';
    r.getCell(4).value = cat?.description_id || '';
    r.getCell(5).value = cat?.description_en || '';

    r.getCell(1).alignment = { horizontal: 'center' };
    r.getCell(3).alignment = { horizontal: 'right' };
    for (let col = 1; col <= 5; col++) {
      r.getCell(col).border = THIN_BORDER;
      r.getCell(col).font = { size: 10 };
    }
  });

  // Row 16: Total weight at C16
  const totalRow = compSheet.getRow(16);
  totalRow.getCell(2).value = 'Total Bobot';
  totalRow.getCell(2).font = { bold: true, size: 10 };
  totalRow.getCell(3).value = { formula: 'SUM(C10:C15)', result: 1 };
  totalRow.getCell(3).numFmt = '0.00%';
  totalRow.getCell(3).font = { bold: true, size: 10 };
  totalRow.getCell(3).alignment = { horizontal: 'right' };
  for (let col = 1; col <= 5; col++) {
    totalRow.getCell(col).border = THIN_BORDER;
  }

  compSheet.getColumn(1).width = 8;
  compSheet.getColumn(2).width = 30;
  compSheet.getColumn(3).width = 14;
  compSheet.getColumn(4).width = 44;
  compSheet.getColumn(5).width = 44;

  // =========================================================================
  // SHEET 4: Daftar-Nilai
  // =========================================================================
  const nilaiSheet = wb.addWorksheet('Daftar-Nilai');
  nilaiSheet.getCell('A1').value = `Daftar Nilai ${courseClass.name} (${courseClass.course_code})`;
  nilaiSheet.getCell('A1').font = { bold: true, size: 13 };

  const headers = [
    'No.',
    'NIM',
    'Nama Mahasiswa',
    'idkrs',
    'Kode Matkul',
    'Nama Matkul',
    'Aktivitas Partisipatif',
    'Hasil Proyek',
    'Quiz',
    'Tugas',
    'UTS',
    'UAS',
    'Nilai Akhir',
    'Nilai Huruf',
  ];
  const headerRow = nilaiSheet.getRow(3);
  headerRow.values = headers;
  headerRow.height = 26;

  headers.forEach((_, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.fill = NAVY_HEADER_FILL;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = THIN_BORDER;
  });

  // Data starts at Row 5 per PRD 4.6
  gradeRows.forEach((student, idx) => {
    const rowNum = 5 + idx;
    const row = nilaiSheet.getRow(rowNum);
    row.getCell(1).value = idx + 1;
    row.getCell(2).value = student.nim;
    row.getCell(3).value = student.full_name;
    row.getCell(4).value = student.idkrs;
    row.getCell(5).value = courseClass.course_code;
    row.getCell(6).value = courseClass.name;
    row.getCell(7).value = student.participatory;
    row.getCell(8).value = student.project;
    row.getCell(9).value = student.quiz;
    row.getCell(10).value = student.assignment;
    row.getCell(11).value = student.uts;
    row.getCell(12).value = student.uas;
    row.getCell(13).value = {
      formula: `ROUND(G${rowNum}*Komponen!$C$10+H${rowNum}*Komponen!$C$11+I${rowNum}*Komponen!$C$12+J${rowNum}*Komponen!$C$13+K${rowNum}*Komponen!$C$14+L${rowNum}*Komponen!$C$15,2)`,
      result: student.final_score,
    };
    row.getCell(14).value = student.letter_grade;

    row.getCell(1).alignment = { horizontal: 'center' };
    row.getCell(2).alignment = { horizontal: 'center' };
    row.getCell(4).alignment = { horizontal: 'center' };
    row.getCell(5).alignment = { horizontal: 'center' };
    row.getCell(14).alignment = { horizontal: 'center' };
    row.getCell(14).font = { bold: true, size: 10 };

    for (let col = 7; col <= 13; col++) {
      row.getCell(col).numFmt = '0.00';
      row.getCell(col).alignment = { horizontal: 'right' };
    }
    for (let col = 1; col <= 14; col++) {
      row.getCell(col).border = THIN_BORDER;
      if (col !== 14) row.getCell(col).font = { size: 10 };
    }
  });

  const colWidths = [6, 15, 28, 16, 14, 28, 14, 14, 11, 11, 11, 11, 13, 12];
  colWidths.forEach((w, i) => {
    nilaiSheet.getColumn(i + 1).width = w;
  });

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

/**
 * Generates Attendance & CPMK Attainment recap workbook (.xlsx)
 */
export async function generateRecapWorkbook(params: {
  courseClass: CourseClass;
  sessions: AttendanceSession[];
  records: AttendanceRecord[];
  gradeRows: StudentGradeRow[];
  cpmkRows: CpmkAttainmentRow[];
}): Promise<Buffer> {
  const { courseClass, sessions, records, gradeRows, cpmkRows } = params;
  const wb = new ExcelJS.Workbook();

  // Sheet 1: Rekap Absensi
  const attSheet = wb.addWorksheet('Rekap-Absensi');
  attSheet.getCell('A1').value = `Rekap Absensi - ${courseClass.name} (${courseClass.course_code})`;
  attSheet.getCell('A1').font = { bold: true, size: 13 };

  const sortedSessions = [...sessions].sort((a, b) => a.meeting_number - b.meeting_number);
  const headers = [
    'No.',
    'NIM',
    'Nama Mahasiswa',
    ...sortedSessions.map((s) => `P${s.meeting_number}`),
    'H',
    'I',
    'S',
    'A',
    'Skor Partisipatif',
  ];

  const hRow = attSheet.getRow(3);
  hRow.values = headers;
  headers.forEach((_, idx) => {
    const c = hRow.getCell(idx + 1);
    c.fill = NAVY_HEADER_FILL;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    c.border = THIN_BORDER;
  });

  const recMap = new Map<string, string>();
  for (const r of records) {
    recMap.set(`${r.session_id}:${r.student_id}`, r.status);
  }

  gradeRows.forEach((student, idx) => {
    const row = attSheet.getRow(4 + idx);
    const vals: Array<string | number> = [idx + 1, student.nim, student.full_name];
    for (const s of sortedSessions) {
      vals.push(recMap.get(`${s.id}:${student.student_id}`) || '-');
    }
    vals.push(
      student.attendance_counts.H,
      student.attendance_counts.I,
      student.attendance_counts.S,
      student.attendance_counts.A,
      student.participatory
    );
    row.values = vals;
    vals.forEach((_, i) => {
      row.getCell(i + 1).border = THIN_BORDER;
      if (i !== 2) row.getCell(i + 1).alignment = { horizontal: 'center' };
    });
  });

  attSheet.getColumn(1).width = 6;
  attSheet.getColumn(2).width = 16;
  attSheet.getColumn(3).width = 28;

  // Sheet 2: Capaian CPMK
  const cpmkSheet = wb.addWorksheet('Capaian-CPMK');
  cpmkSheet.getCell('A1').value = `Laporan Ketercapaian CPMK - ${courseClass.name}`;
  cpmkSheet.getCell('A1').font = { bold: true, size: 13 };
  const chRow = cpmkSheet.getRow(3);
  chRow.values = ['Kode CPMK', 'Deskripsi', 'Jumlah Instrumen', 'Rata-rata Nilai', 'Tingkat Ketuntasan (%)'];
  for (let col = 1; col <= 5; col++) {
    const c = chRow.getCell(col);
    c.fill = GREEN_HEADER_FILL;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    c.border = THIN_BORDER;
  }

  cpmkRows.forEach((item, idx) => {
    const r = cpmkSheet.getRow(4 + idx);
    r.values = [item.code, item.description, item.linked_items, item.average_score, item.mastery_rate];
    for (let col = 1; col <= 5; col++) {
      r.getCell(col).border = THIN_BORDER;
    }
  });
  cpmkSheet.getColumn(1).width = 16;
  cpmkSheet.getColumn(2).width = 50;
  cpmkSheet.getColumn(3).width = 18;
  cpmkSheet.getColumn(4).width = 18;
  cpmkSheet.getColumn(5).width = 22;

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

/**
 * Generates Quiz Question Import Template (.xlsx) per PRD Section 4.4
 */
export async function generateQuizTemplateWorkbook(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('Bank-Soal-Quiz');
  const headers = [
    'Nomor',
    'Pertanyaan',
    'Opsi_A',
    'Opsi_B',
    'Opsi_C',
    'Opsi_D',
    'Opsi_E',
    'Kunci_Jawaban',
    'Poin',
    'Kode_CPMK',
  ];
  const hRow = sheet.getRow(1);
  hRow.values = headers;
  headers.forEach((_, idx) => {
    const c = hRow.getCell(idx + 1);
    c.fill = NAVY_HEADER_FILL;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
  });

  sheet.getRow(2).values = [
    1,
    'Contoh pertanyaan: Protokol apa yang dipakai untuk koneksi AI ke LMS ini?',
    'FTP',
    'MCP (Model Context Protocol)',
    'SMTP',
    'POP3',
    'SSH',
    'B',
    20,
    'CPMK-1',
  ];

  sheet.columns.forEach((col, i) => {
    col.width = i === 1 ? 45 : i >= 2 && i <= 6 ? 24 : 15;
  });

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

/**
 * Generates Student Import Template (.xlsx) per PRD Section 3
 */
export async function generateStudentTemplateWorkbook(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('Daftar-Mahasiswa');
  const headers = ['NIM', 'Nama Mahasiswa', 'idkrs', 'Email'];
  const hRow = sheet.getRow(1);
  hRow.values = headers;
  headers.forEach((_, idx) => {
    const c = hRow.getCell(idx + 1);
    c.fill = NAVY_HEADER_FILL;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
  });
  sheet.getRow(2).values = ['202401099', 'Nadia Kusuma Putri', 'KRS20261099', 'nadia.202401099@nexoralms.edu'];
  sheet.getColumn(1).width = 18;
  sheet.getColumn(2).width = 30;
  sheet.getColumn(3).width = 18;
  sheet.getColumn(4).width = 32;

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}
