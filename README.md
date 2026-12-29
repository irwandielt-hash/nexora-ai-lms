# Nexora LMS — Personal AI-Ready Learning Management System

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Firwandielt-hash%2Fnexora-ai-lms&env=NEXT_PUBLIC_SUPABASE_URL,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY&envDescription=Kredensial%20proyek%20Supabase%20Personal-AI-LMS&project-name=nexora-lms&repository-name=nexora-ai-lms)

Learning Management System (LMS) pribadi untuk dosen tunggal dengan arsitektur **Zero-Blob Google Drive**, database **Supabase PostgreSQL + RLS**, **Ekspor Nilai 4 Sheet SIAKAD**, dan **Native Remote MCP Server (`/api/mcp`)** untuk Gemini & ChatGPT.

## Fitur Utama
- **Dashboard Analitik Modern** (Sidebar Navy-Teal, 4 KPI, Alur Perkuliahan 5 Tahap Chevron, Target Semester Gauge, Distribusi Nilai Donut, Performa Mahasiswa, Tenggat Terdekat, Log Aktivitas MCP, dan Proyeksi Nilai).
- **Kelas & RPS Dwibahasa (Pertemuan 1–16):** Metadata sinkron SIAKAD (`KODE MK`, `NAMA MK`, `NAMA KELAS`, `Prodi`, `Fakultas`, `Semester`, `Nama Dosen`), materi Indonesia & Inggris, tautan Google Drive, status Draft/Published.
- **Manajemen Akun Mahasiswa:** Tambah manual & impor massal `.xlsx`/`.csv` atau langsung dari file SIAKAD (`NIM`, `Nama Mahasiswa`, `idkrs`) secara *in-memory* (zero storage) + ekspor CSV kredensial awal.
- **Absensi & Aktivitas Partisipatif:** Matriks `H/I/S/A`, tombol *Tandai Semua Hadir*, bobot koefisien kustom, dan skor partisipatif otomatis.
- **Tugas, Proyek & Rubrik Kustom:** Pembuat rubrik dinamis, template rubrik, studio penilaian berdampingan (mendukung status `AI Draft MCP`), serta **Validator Tautan Google Drive 2 Lapis** (format domain + cek akses publik *Restricted*).
- **Quiz Pilihan Ganda:** Impor bank soal `.xlsx`, acak soal & opsi, timer server (*auto-submit*), dan kunci jawaban terisolasi ketat oleh PostgreSQL RLS.
- **Rekap Nilai 6 Komponen, CPMK & Ekspor SIAKAD 4 Sheet (`.xlsx`):** Sheet `RPS`, `Skala-Nilai` (10 tingkat `T`–`A`), `Komponen` (total 100%), dan `Daftar-Nilai` (lengkap dengan `idkrs` & rumus Excel).
- **Remote MCP Server (`/api/mcp`):** Streamable HTTP menggunakan `@modelcontextprotocol/sdk` + `zod`, Personal API Key `lms_mcp_...` (SHA-256), log audit real-time, pembaca dokumen Drive *on-the-fly*, dan 10 tool MCP.

## Environment Variables (Vercel)
Atur variabel berikut di **Vercel Project Settings → Environment Variables**:

```env
NEXT_PUBLIC_SUPABASE_URL=https://osxruesljhpydaljykko.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_crZgcW0v4NTAnuk7Zz3Vog_NA1skQIU
# Opsional (untuk Supabase Admin API auth.admin.createUser):
SUPABASE_SERVICE_ROLE_KEY=
```

## Akun Demo Awal
- **Dosen (Admin):** `dosen@nexoralms.edu` / `DosenLMS2026!`
- **Mahasiswa:** `mhs1@nexoralms.edu` / `Mahasiswa2026!` (hingga `mhs8`)
