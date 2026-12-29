export type UserRole = 'lecturer' | 'student';

export interface Profile {
  id: string;
  role: UserRole;
  full_name: string;
  email: string | null;
  nim: string | null;
  nidn: string | null;
  avatar_url: string | null;
  must_change_password: boolean;
  created_at: string;
  updated_at: string;
}

export interface AttendanceWeights {
  H: number;
  I: number;
  S: number;
  A: number;
}

export interface GradeScaleItem {
  letter: string;
  min: number;
  max: number;
}

export interface CourseClass {
  id: string;
  lecturer_id: string;
  course_code: string;
  name: string;
  class_group: string;
  study_program: string;
  faculty: string;
  semester: string;
  lecturer_display_name: string;
  is_archived: boolean;
  attendance_weights_json: AttendanceWeights;
  grade_scale_json: GradeScaleItem[];
  created_at: string;
  updated_at: string;
}

export type SiakadKey =
  | 'participatory'
  | 'project'
  | 'quiz'
  | 'assignment'
  | 'uts'
  | 'uas';

export interface GradeCategory {
  id: string;
  class_id: string;
  siakad_key: SiakadKey;
  name: string;
  weight_percent: number;
  description_id: string;
  description_en: string;
  project_drive_url: string | null;
  sort_order: number;
}

export interface ClassEnrollment {
  id: string;
  class_id: string;
  student_id: string;
  idkrs: string;
  participation_bonus: number;
  enrolled_at: string;
  profiles?: Profile;
}

export interface LearningOutcome {
  id: string;
  class_id: string;
  code: string;
  description: string;
  created_at: string;
}

export interface DriveLinkItem {
  title: string;
  url: string;
  type?: 'docs' | 'slides' | 'sheets' | 'pdf' | 'video' | 'folder' | 'drive';
}

export interface Material {
  id: string;
  class_id: string;
  meeting_number: number;
  title_id: string;
  title_en: string;
  description: string;
  drive_links_json: DriveLinkItem[];
  status: 'draft' | 'published';
  created_at: string;
  updated_at: string;
}

export interface AttendanceSession {
  id: string;
  class_id: string;
  meeting_number: number;
  session_date: string;
  topic: string;
  created_at: string;
}

export type AttendanceStatus = 'H' | 'I' | 'S' | 'A';

export interface AttendanceRecord {
  id: string;
  session_id: string;
  student_id: string;
  status: AttendanceStatus;
  notes: string;
  updated_at: string;
}

export interface RubricLevel {
  label: string;
  points: number;
  description?: string;
}

export interface RubricCriterion {
  id: string;
  assignment_id: string;
  title: string;
  description: string;
  max_points: number;
  levels_json: RubricLevel[];
  sort_order: number;
}

export interface RubricTemplate {
  id: string;
  lecturer_id: string;
  name: string;
  description: string;
  criteria_json: Array<{
    title: string;
    description: string;
    max_points: number;
    levels?: RubricLevel[];
  }>;
  created_at: string;
}

export interface Assignment {
  id: string;
  class_id: string;
  category_id: string;
  title: string;
  instructions: string;
  drive_attachment_url: string | null;
  due_date: string | null;
  max_score: number;
  status: 'draft' | 'published' | 'closed';
  created_at: string;
  updated_at: string;
}

export interface Submission {
  id: string;
  assignment_id: string;
  student_id: string;
  drive_url: string;
  drive_access_verified: boolean;
  submitted_at: string;
  total_score: number | null;
  feedback: string;
  grading_status: 'pending' | 'ai_draft' | 'published';
  graded_at: string | null;
}

export interface SubmissionRubricScore {
  id: string;
  submission_id: string;
  criterion_id: string;
  points_awarded: number;
  comment: string;
}

export interface Quiz {
  id: string;
  class_id: string;
  category_id: string;
  title: string;
  description: string;
  duration_minutes: number;
  max_attempts: number;
  shuffle_questions: boolean;
  shuffle_options: boolean;
  scoring_policy: 'highest' | 'latest';
  open_at: string | null;
  close_at: string | null;
  status: 'draft' | 'published' | 'closed';
  created_at: string;
  updated_at: string;
}

export interface QuizQuestion {
  id: string;
  quiz_id: string;
  question_text: string;
  options_json: Record<string, string>;
  correct_option?: string;
  points: number;
  outcome_id: string | null;
  sort_order: number;
}

export interface QuizAttempt {
  id: string;
  quiz_id: string;
  student_id: string;
  attempt_number: number;
  started_at: string;
  submitted_at: string | null;
  answers_json: Record<string, string>;
  score: number | null;
}

export interface McpApiKey {
  id: string;
  lecturer_id: string;
  label: string;
  key_prefix: string;
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

export interface McpAuditLog {
  id: string;
  api_key_id: string | null;
  lecturer_id: string;
  tool_name: string;
  arguments_summary: string;
  status: 'success' | 'error';
  error_message: string | null;
  created_at: string;
}

export interface StudentGradeRow {
  student_id: string;
  nim: string;
  full_name: string;
  idkrs: string;
  participatory: number;
  project: number;
  quiz: number;
  assignment: number;
  uts: number;
  uas: number;
  final_score: number;
  letter_grade: string;
  attendance_counts: { H: number; I: number; S: number; A: number };
}

export const DEFAULT_GRADE_SCALE: GradeScaleItem[] = [
  { letter: 'T', min: 0.0, max: 0.99 },
  { letter: 'E', min: 1.0, max: 24.99 },
  { letter: 'D', min: 25.0, max: 49.99 },
  { letter: 'C', min: 50.0, max: 54.99 },
  { letter: 'C+', min: 55.0, max: 59.99 },
  { letter: 'B-', min: 60.0, max: 64.99 },
  { letter: 'B', min: 65.0, max: 69.99 },
  { letter: 'B+', min: 70.0, max: 74.99 },
  { letter: 'A-', min: 75.0, max: 79.99 },
  { letter: 'A', min: 80.0, max: 100.0 },
];

export const DEFAULT_ATTENDANCE_WEIGHTS: AttendanceWeights = {
  H: 1.0,
  I: 0.5,
  S: 0.5,
  A: 0.0,
};
