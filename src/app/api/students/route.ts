import { NextRequest, NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import crypto from 'crypto';
import { createAdminClient, createClient } from '@/lib/supabase/server';

interface StudentInputRow {
  full_name: string;
  nim: string;
  idkrs: string;
  email: string;
  password: string;
}

function generateInitialPassword(nim: string): string {
  const cleanNim = nim.replace(/[^a-zA-Z0-9]/g, '');
  if (cleanNim.length >= 4) {
    return `Mhs@${cleanNim}`;
  }
  return `Mhs@${crypto.randomBytes(3).toString('hex')}`;
}

function buildEmailFromNim(nim: string, fullName: string): string {
  const slug = (nim || fullName)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 20);
  return `${slug || 'mhs' + Date.now()}@nexoralms.edu`;
}

async function createOrEnrollStudent(params: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  adminClient: ReturnType<typeof createAdminClient>;
  row: StudentInputRow;
  classId: string | null;
  mustChangePassword: boolean;
}) {
  const { supabase, adminClient, row, classId, mustChangePassword } = params;

  if (adminClient) {
    // Official Supabase Admin API path when SUPABASE_SERVICE_ROLE_KEY is configured
    const { data: existingProfile } = await adminClient
      .from('profiles')
      .select('id, email')
      .or(
        row.nim
          ? `email.eq.${row.email},nim.eq.${row.nim}`
          : `email.eq.${row.email}`
      )
      .maybeSingle();

    let studentId = existingProfile?.id as string | undefined;
    let createdNew = false;

    if (!studentId) {
      const { data: created, error: createErr } =
        await adminClient.auth.admin.createUser({
          email: row.email,
          password: row.password,
          email_confirm: true,
          app_metadata: {
            role: 'student',
            must_change_password: mustChangePassword,
          },
          user_metadata: {
            full_name: row.full_name,
            nim: row.nim || null,
          },
        });
      if (createErr) throw createErr;
      studentId = created.user.id;
      createdNew = true;
    }

    if (classId && studentId) {
      const { error: enrErr } = await adminClient
        .from('class_enrollments')
        .upsert(
          {
            class_id: classId,
            student_id: studentId,
            idkrs: row.idkrs || '',
          },
          { onConflict: 'class_id,student_id' }
        );
      if (enrErr) throw enrErr;
    }

    return {
      student_id: studentId,
      full_name: row.full_name,
      nim: row.nim,
      idkrs: row.idkrs,
      email: row.email,
      initial_password: createdNew ? row.password : '(Akun sudah ada)',
      created_new: createdNew,
    };
  }

  // Lecturer-authenticated secure RPC fallback (does not disconnect lecturer session)
  const { data, error } = await supabase.rpc('admin_create_student_account', {
    p_email: row.email,
    p_password: row.password,
    p_full_name: row.full_name,
    p_nim: row.nim || null,
    p_class_id: classId,
    p_idkrs: row.idkrs || '',
    p_must_change_password: mustChangePassword,
  });

  if (error) throw error;
  const res = data as {
    student_id: string;
    email: string;
    full_name: string;
    nim: string | null;
    created_new: boolean;
  };

  return {
    student_id: res.student_id,
    full_name: res.full_name,
    nim: res.nim || row.nim,
    idkrs: row.idkrs,
    email: res.email,
    initial_password: res.created_new ? row.password : '(Akun sudah ada)',
    created_new: res.created_new,
  };
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    if (profile?.role !== 'lecturer') {
      return NextResponse.json(
        { error: 'Hanya dosen yang dapat membuat akun mahasiswa.' },
        { status: 403 }
      );
    }

    const adminClient = createAdminClient();
    const contentType = request.headers.get('content-type') || '';

    // Mode 1: Bulk Excel / SIAKAD / CSV upload (processed purely in memory, zero storage)
    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const file = formData.get('file') as File | null;
      const classId = (formData.get('class_id') as string) || null;
      const mustChangePassword = formData.get('must_change_password') !== 'false';

      if (!file) {
        return NextResponse.json(
          { error: 'File Excel atau CSV wajib diunggah.' },
          { status: 400 }
        );
      }

      const arrayBuffer = await file.arrayBuffer();
      const rows: StudentInputRow[] = [];

      if (file.name.toLowerCase().endsWith('.csv')) {
        const text = Buffer.from(arrayBuffer).toString('utf-8');
        const lines = text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        if (lines.length >= 2) {
          const headers = lines[0]
            .split(/[,;]/)
            .map((h) => h.trim().toLowerCase());
          const nimIdx = headers.findIndex((h) => h.includes('nim'));
          const nameIdx = headers.findIndex((h) => h.includes('nama'));
          const idkrsIdx = headers.findIndex((h) => h.includes('idkrs'));
          const emailIdx = headers.findIndex((h) => h.includes('email'));

          for (let i = 1; i < lines.length; i++) {
            const cols = lines[i].split(/[,;]/).map((c) => c.trim().replace(/^"|"$/g, ''));
            const nim = nimIdx >= 0 ? cols[nimIdx] || '' : cols[0] || '';
            const full_name = nameIdx >= 0 ? cols[nameIdx] || '' : cols[1] || '';
            const idkrs = idkrsIdx >= 0 ? cols[idkrsIdx] || '' : cols[2] || '';
            const rawEmail = emailIdx >= 0 ? cols[emailIdx] || '' : '';
            if (!full_name && !nim) continue;
            rows.push({
              nim,
              full_name: full_name || `Mahasiswa ${nim}`,
              idkrs,
              email: rawEmail || buildEmailFromNim(nim, full_name),
              password: generateInitialPassword(nim),
            });
          }
        }
      } else {
        // Parse .xlsx directly in memory — supports BOTH standard template & raw SIAKAD Daftar-Nilai!
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(arrayBuffer);

        const sheet =
          wb.getWorksheet('Daftar-Nilai') ||
          wb.getWorksheet('Daftar-Mahasiswa') ||
          wb.worksheets[0];

        if (!sheet) {
          return NextResponse.json(
            { error: 'Worksheet tidak ditemukan dalam file Excel.' },
            { status: 400 }
          );
        }

        // Detect header row (Row 1 for standard template, Row 3 for SIAKAD Daftar-Nilai)
        let headerRowIdx = 1;
        let nimCol = -1;
        let nameCol = -1;
        let idkrsCol = -1;
        let emailCol = -1;

        for (let r = 1; r <= Math.min(10, sheet.rowCount); r++) {
          const row = sheet.getRow(r);
          row.eachCell((cell, colNumber) => {
            const val = String(cell.value ?? '').trim().toLowerCase();
            if (val === 'nim') nimCol = colNumber;
            if (val.includes('nama mahasiswa') || val === 'nama' || val === 'nama lengkap') {
              nameCol = colNumber;
            }
            if (val === 'idkrs' || val === 'id krs') idkrsCol = colNumber;
            if (val === 'email') emailCol = colNumber;
          });
          if (nimCol > 0 && nameCol > 0) {
            headerRowIdx = r;
            break;
          }
        }

        if (nimCol === -1 && nameCol === -1) {
          nimCol = 1;
          nameCol = 2;
          idkrsCol = 3;
          emailCol = 4;
        }

        for (let r = headerRowIdx + 1; r <= sheet.rowCount; r++) {
          const row = sheet.getRow(r);
          const nim = nimCol > 0 ? String(row.getCell(nimCol).value ?? '').trim() : '';
          const full_name = nameCol > 0 ? String(row.getCell(nameCol).value ?? '').trim() : '';
          const idkrs = idkrsCol > 0 ? String(row.getCell(idkrsCol).value ?? '').trim() : '';
          const rawEmail = emailCol > 0 ? String(row.getCell(emailCol).value ?? '').trim() : '';

          if (!nim && !full_name) continue;
          if (nim.toLowerCase() === 'nim' || full_name.toLowerCase().includes('nama mahasiswa')) continue;

          rows.push({
            nim,
            full_name: full_name || `Mahasiswa ${nim}`,
            idkrs,
            email: rawEmail || buildEmailFromNim(nim, full_name),
            password: generateInitialPassword(nim),
          });
        }
      }

      if (rows.length === 0) {
        return NextResponse.json(
          { error: 'Tidak ada baris mahasiswa valid yang ditemukan dalam file.' },
          { status: 400 }
        );
      }

      const results = [];
      const errors = [];

      for (const row of rows) {
        try {
          const created = await createOrEnrollStudent({
            supabase,
            adminClient,
            row,
            classId,
            mustChangePassword,
          });
          results.push(created);
        } catch (err) {
          errors.push({
            nim: row.nim,
            full_name: row.full_name,
            error: err instanceof Error ? err.message : 'Gagal membuat akun',
          });
        }
      }

      return NextResponse.json({
        imported_count: results.length,
        error_count: errors.length,
        credentials: results,
        errors,
      });
    }

    // Mode 2: Manual JSON creation
    const body = await request.json();
    const full_name = String(body.full_name || '').trim();
    const nim = String(body.nim || '').trim();
    const idkrs = String(body.idkrs || '').trim();
    const email =
      String(body.email || '').trim() || buildEmailFromNim(nim, full_name);
    const password =
      String(body.password || '').trim() || generateInitialPassword(nim);
    const classId = body.class_id ? String(body.class_id) : null;
    const mustChangePassword = body.must_change_password !== false;

    if (!full_name) {
      return NextResponse.json(
        { error: 'Nama lengkap mahasiswa wajib diisi.' },
        { status: 400 }
      );
    }

    const result = await createOrEnrollStudent({
      supabase,
      adminClient,
      row: { full_name, nim, idkrs, email, password },
      classId,
      mustChangePassword,
    });

    return NextResponse.json({
      success: true,
      credential: result,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Terjadi kesalahan server.' },
      { status: 500 }
    );
  }
}
