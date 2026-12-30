import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import { createAnonServerClient } from '@/lib/supabase/server';
import { computeClassGradebook } from '@/lib/grades';
import { fetchDriveTextContent } from '@/lib/drive';
import { getPublicOrigin, OAUTH_CORS_HEADERS } from '@/lib/oauth';
import {
  Assignment,
  AttendanceRecord,
  AttendanceSession,
  ClassEnrollment,
  CourseClass,
  GradeCategory,
  Quiz,
  QuizAttempt,
  Submission,
} from '@/types/lms';

async function callMcpDb(
  keyHash: string,
  toolName: string,
  args: Record<string, unknown> = {}
) {
  const supabase = createAnonServerClient();
  const { data, error } = await supabase.rpc('mcp_execute_tool', {
    p_key_hash: keyHash,
    p_tool_name: toolName,
    p_args: args,
  });

  if (error) {
    throw new Error(error.message);
  }
  return data;
}

function buildMcpServer(keyHash: string) {
  const server = new McpServer({
    name: 'nexora-personal-lms-mcp',
    version: '1.2.0',
  });

  // 1. list_classes
  server.tool(
    'list_classes',
    'Menampilkan daftar kelas aktif milik dosen beserta jumlah mahasiswa terdaftar.',
    {
      semester: z.string().optional().describe('Kode semester 5 digit (opsional), misal 20261'),
    },
    async ({ semester }) => {
      const data = await callMcpDb(keyHash, 'list_classes', {
        semester: semester || '',
      });
      return {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
      };
    }
  );

  // 2. get_class_gradebook
  server.tool(
    'get_class_gradebook',
    'Mengambil rekap nilai sementara 6 komponen SIAKAD, nilai akhir, nilai huruf, dan capaian CPMK per kelas.',
    {
      class_id: z.string().uuid().describe('UUID kelas'),
      student_nim: z.string().optional().describe('Filter berdasarkan NIM mahasiswa (opsional)'),
    },
    async ({ class_id, student_nim }) => {
      const raw = (await callMcpDb(keyHash, 'get_class_gradebook', {
        class_id,
        student_nim: student_nim || '',
      })) as {
        class: CourseClass;
        categories: GradeCategory[];
        students: Array<{
          student_id: string;
          nim: string;
          full_name: string;
          idkrs: string;
          participation_bonus: number;
        }>;
        attendance_sessions: AttendanceSession[];
        attendance_records: AttendanceRecord[];
        assignments: Assignment[];
        submissions: Submission[];
        quizzes: Quiz[];
        quiz_attempts: QuizAttempt[];
      };

      const enrollments: ClassEnrollment[] = (raw.students || []).map((s) => ({
        id: s.student_id,
        class_id,
        student_id: s.student_id,
        idkrs: s.idkrs,
        participation_bonus: s.participation_bonus,
        enrolled_at: '',
        profiles: {
          id: s.student_id,
          role: 'student',
          full_name: s.full_name,
          email: null,
          nim: s.nim,
          nidn: null,
          avatar_url: null,
          must_change_password: false,
          created_at: '',
          updated_at: '',
        },
      }));

      const gradebook = computeClassGradebook({
        courseClass: raw.class,
        categories: raw.categories || [],
        enrollments,
        sessions: raw.attendance_sessions || [],
        records: raw.attendance_records || [],
        assignments: raw.assignments || [],
        submissions: raw.submissions || [],
        quizzes: raw.quizzes || [],
        quizAttempts: raw.quiz_attempts || [],
      });

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                class: {
                  id: raw.class.id,
                  course_code: raw.class.course_code,
                  name: raw.class.name,
                  class_group: raw.class.class_group,
                  semester: raw.class.semester,
                },
                weights: (raw.categories || []).map((c) => ({
                  key: c.siakad_key,
                  name: c.name,
                  weight_percent: c.weight_percent,
                })),
                gradebook,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  // 3. get_attendance_summary
  server.tool(
    'get_attendance_summary',
    'Mengambil rekap kehadiran (H/I/S/A) dan bobot Aktivitas Partisipatif per kelas atau pertemuan.',
    {
      class_id: z.string().uuid(),
      meeting_number: z.number().int().min(1).max(16).optional(),
    },
    async ({ class_id, meeting_number }) => {
      const data = await callMcpDb(keyHash, 'get_attendance_summary', {
        class_id,
        meeting_number: meeting_number ?? '',
      });
      return {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
      };
    }
  );

  // 4. list_submissions
  server.tool(
    'list_submissions',
    'Melihat daftar mahasiswa yang sudah atau belum mengumpulkan tugas beserta tautan Google Drive.',
    {
      assignment_id: z.string().uuid(),
      status: z
        .enum(['pending', 'ai_draft', 'published', 'submitted', 'not_submitted'])
        .optional(),
    },
    async ({ assignment_id, status }) => {
      const data = await callMcpDb(keyHash, 'list_submissions', {
        assignment_id,
        status: status || '',
      });
      return {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
      };
    }
  );

  // 5. read_drive_submission (On-the-fly Google Drive reader + Rubric details)
  server.tool(
    'read_drive_submission',
    'Mengambil isi teks dari tautan Google Drive tugas mahasiswa (Docs/Slides/Sheets/PDF) secara on-the-fly beserta kriteria rubrik terkait untuk dinilai AI.',
    {
      submission_id: z.string().uuid(),
    },
    async ({ submission_id }) => {
      const meta = (await callMcpDb(keyHash, 'read_drive_submission', {
        submission_id,
      })) as {
        submission_id: string;
        assignment_title: string;
        instructions: string;
        max_score: number;
        student_name: string;
        student_nim: string;
        drive_url: string;
        rubric_criteria: unknown[];
      };

      const driveContent = await fetchDriveTextContent(meta.drive_url);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                ...meta,
                drive_fetch_ok: driveContent.ok,
                drive_note: driveContent.note,
                document_text: driveContent.content,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  // 6. create_material
  server.tool(
    'create_material',
    'Membuat materi ajar/RPS baru pada pertemuan tertentu (mendukung judul dwibahasa Indonesia & Inggris, default status Draft).',
    {
      class_id: z.string().uuid(),
      meeting_number: z.number().int().min(1).max(16),
      title_id: z.string().min(1),
      title_en: z.string().optional().default(''),
      content: z.string().optional().default(''),
      drive_url: z.string().optional().default(''),
      status: z.enum(['draft', 'published']).optional().default('draft'),
    },
    async (args) => {
      const data = await callMcpDb(keyHash, 'create_material', args);
      return {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
      };
    }
  );

  // 7. create_assignment_with_rubric
  server.tool(
    'create_assignment_with_rubric',
    'Membuat tugas baru lengkap dengan deadline, kategori komponen SIAKAD, pemetaan CPMK, dan struktur kriteria rubrik.',
    {
      class_id: z.string().uuid(),
      category_key: z
        .enum(['project', 'quiz', 'assignment', 'uts', 'uas'])
        .default('assignment'),
      title: z.string().min(1),
      instructions: z.string().optional().default(''),
      due_date: z.string().optional().default(''),
      status: z.enum(['draft', 'published']).optional().default('draft'),
      rubric_criteria: z
        .array(
          z.object({
            title: z.string().min(1),
            description: z.string().optional().default(''),
            max_points: z.number().positive(),
          })
        )
        .optional()
        .default([]),
      sub_cpmk_ids: z.array(z.string().uuid()).optional().default([]),
    },
    async (args) => {
      const data = await callMcpDb(keyHash, 'create_assignment_with_rubric', args);
      return {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
      };
    }
  );

  // 8. create_quiz_with_questions
  server.tool(
    'create_quiz_with_questions',
    'Membuat quiz pilihan ganda baru beserta array soal, durasi timer, dan kunci jawaban.',
    {
      class_id: z.string().uuid(),
      title: z.string().min(1),
      description: z.string().optional().default(''),
      duration_minutes: z.number().int().positive().default(20),
      max_attempts: z.number().int().positive().default(1),
      status: z.enum(['draft', 'published']).optional().default('draft'),
      questions: z.array(
        z.object({
          question_text: z.string().min(1),
          options: z.record(z.string(), z.string()),
          correct_option: z.enum(['A', 'B', 'C', 'D', 'E']),
          points: z.number().positive().default(10),
        })
      ),
    },
    async (args) => {
      const data = await callMcpDb(keyHash, 'create_quiz_with_questions', args);
      return {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
      };
    }
  );

  // 9. grade_submission_by_rubric
  server.tool(
    'grade_submission_by_rubric',
    'Menyimpan skor tiap kriteria rubrik dan catatan umpan balik hasil evaluasi AI pada tugas mahasiswa (default grading_status = ai_draft).',
    {
      submission_id: z.string().uuid(),
      rubric_scores: z
        .array(
          z.object({
            criterion_id: z.string().uuid(),
            points_awarded: z.number().min(0),
            comment: z.string().optional().default(''),
          })
        )
        .optional(),
      total_score: z.number().min(0).optional(),
      feedback: z.string().default(''),
      is_draft: z.boolean().optional().default(true),
    },
    async (args) => {
      const data = await callMcpDb(keyHash, 'grade_submission_by_rubric', args);
      return {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
      };
    }
  );

  // 10. record_attendance
  server.tool(
    'record_attendance',
    'Mencatat atau memperbarui status kehadiran (H/I/S/A) mahasiswa pada pertemuan tertentu.',
    {
      class_id: z.string().uuid(),
      meeting_number: z.number().int().min(1).max(16),
      date: z.string().optional().default(''),
      topic: z.string().optional().default(''),
      records: z.array(
        z.object({
          student_id: z.string().uuid().optional(),
          nim: z.string().optional(),
          status: z.enum(['H', 'I', 'S', 'A']),
          notes: z.string().optional().default(''),
        })
      ),
    },
    async (args) => {
      const data = await callMcpDb(keyHash, 'record_attendance', args);
      return {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
      };
    }
  );

  return server;
}

function extractBearerToken(req: NextRequest): string | null {
  const auth = req.headers.get('authorization') || '';
  if (!auth.toLowerCase().startsWith('bearer ')) return null;
  const token = auth.slice(7).trim();
  return token || null;
}

function unauthorizedMcpResponse(request: NextRequest, invalidToken = false) {
  const origin = getPublicOrigin(request);
  const resourceMetadataUrl = `${origin}/.well-known/oauth-protected-resource/api/mcp`;
  const wwwAuth = invalidToken
    ? `Bearer error="invalid_token", resource_metadata="${resourceMetadataUrl}", scope="mcp:tools"`
    : `Bearer resource_metadata="${resourceMetadataUrl}", scope="mcp:tools"`;

  return NextResponse.json(
    {
      jsonrpc: '2.0',
      error: {
        code: -32001,
        message: invalidToken
          ? 'Unauthorized: Invalid or revoked access token'
          : 'Unauthorized: OAuth 2.1 Bearer token required',
      },
      id: null,
    },
    {
      status: 401,
      headers: {
        ...OAUTH_CORS_HEADERS,
        'WWW-Authenticate': wwwAuth,
      },
    }
  );
}

async function handleMcpRequest(request: NextRequest) {
  const token = extractBearerToken(request);
  if (!token) {
    return unauthorizedMcpResponse(request, false);
  }

  const keyHash = crypto.createHash('sha256').update(token).digest('hex');

  // Verify token hash is active so revoked/invalid tokens return strict HTTP 401 for OAuth refresh
  const supabase = createAnonServerClient();
  const { data: valid } = await supabase.rpc('mcp_verify_key_hash', {
    p_key_hash: keyHash,
  });

  if (!valid) {
    return unauthorizedMcpResponse(request, true);
  }

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  const server = buildMcpServer(keyHash);
  await server.connect(transport);

  const response = await transport.handleRequest(request);
  const headers = new Headers(response.headers);
  Object.entries(OAUTH_CORS_HEADERS).forEach(([k, v]) => headers.set(k, v));

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export async function POST(request: NextRequest) {
  return handleMcpRequest(request);
}

export async function GET(request: NextRequest) {
  return handleMcpRequest(request);
}

export async function DELETE(request: NextRequest) {
  return handleMcpRequest(request);
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: OAUTH_CORS_HEADERS });
}
