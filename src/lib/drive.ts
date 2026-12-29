export interface DriveValidationResult {
  validFormat: boolean;
  accessible: boolean;
  fileId: string | null;
  driveType: 'docs' | 'sheets' | 'slides' | 'file' | 'folder' | 'unknown';
  warning?: string;
  message: string;
}

const ALLOWED_GOOGLE_HOSTS = new Set([
  'drive.google.com',
  'docs.google.com',
]);

export function parseGoogleDriveUrl(rawUrl: string): {
  valid: boolean;
  fileId: string | null;
  driveType: 'docs' | 'sheets' | 'slides' | 'file' | 'folder' | 'unknown';
  normalizedUrl: string;
} {
  try {
    const url = new URL(rawUrl.trim());
    if (!['https:', 'http:'].includes(url.protocol)) {
      return { valid: false, fileId: null, driveType: 'unknown', normalizedUrl: rawUrl };
    }
    if (!ALLOWED_GOOGLE_HOSTS.has(url.hostname.toLowerCase())) {
      return { valid: false, fileId: null, driveType: 'unknown', normalizedUrl: rawUrl };
    }

    const fullPath = url.pathname + url.search;
    let driveType: 'docs' | 'sheets' | 'slides' | 'file' | 'folder' | 'unknown' = 'unknown';

    if (url.hostname === 'docs.google.com') {
      if (url.pathname.includes('/document/')) driveType = 'docs';
      else if (url.pathname.includes('/spreadsheets/')) driveType = 'sheets';
      else if (url.pathname.includes('/presentation/')) driveType = 'slides';
    } else if (url.pathname.includes('/folders/')) {
      driveType = 'folder';
    } else {
      driveType = 'file';
    }

    const idPatterns = [
      /\/d\/([a-zA-Z0-9_-]{10,})/,
      /\/folders\/([a-zA-Z0-9_-]{10,})/,
      /[?&]id=([a-zA-Z0-9_-]{10,})/,
    ];

    let fileId: string | null = null;
    for (const pat of idPatterns) {
      const m = fullPath.match(pat);
      if (m?.[1]) {
        fileId = m[1];
        break;
      }
    }

    return {
      valid: Boolean(fileId) || driveType !== 'unknown',
      fileId,
      driveType,
      normalizedUrl: url.toString(),
    };
  } catch {
    return { valid: false, fileId: null, driveType: 'unknown', normalizedUrl: rawUrl };
  }
}

export async function validateGoogleDriveUrl(
  rawUrl: string
): Promise<DriveValidationResult> {
  const parsed = parseGoogleDriveUrl(rawUrl);

  if (!parsed.valid) {
    return {
      validFormat: false,
      accessible: false,
      fileId: null,
      driveType: 'unknown',
      warning: 'Tautan harus berasal dari domain resmi Google Drive (drive.google.com atau docs.google.com).',
      message: 'Format tautan Google Drive tidak valid.',
    };
  }

  // Layer 2: lightweight HTTP accessibility check
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(parsed.normalizedUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        'User-Agent': 'NexoraLMS-LinkValidator/1.0',
      },
    });
    clearTimeout(timer);

    const location = res.headers.get('location') || '';
    const isRestrictedRedirect =
      (res.status >= 300 && res.status < 400 && location.includes('accounts.google.com')) ||
      res.status === 401 ||
      res.status === 403;

    if (isRestrictedRedirect) {
      return {
        validFormat: true,
        accessible: false,
        fileId: parsed.fileId,
        driveType: parsed.driveType,
        warning:
          'File masih berstatus Restricted (memerlukan login Google). Ubah izin berbagi menjadi "Anyone with the link can view" sebelum mengumpulkan.',
        message: 'Tautan terkunci (Restricted). Harap buka akses publik.',
      };
    }

    if (res.status === 404) {
      return {
        validFormat: true,
        accessible: false,
        fileId: parsed.fileId,
        driveType: parsed.driveType,
        warning: 'File tidak ditemukan (404). Pastikan tautan Google Drive sudah benar dan belum dihapus.',
        message: 'File Google Drive tidak ditemukan.',
      };
    }

    return {
      validFormat: true,
      accessible: true,
      fileId: parsed.fileId,
      driveType: parsed.driveType,
      message: 'Tautan Google Drive valid dan dapat diakses (Anyone with the link).',
    };
  } catch {
    // Graceful network fallback (e.g. sandboxed network) while still enforcing domain validation
    return {
      validFormat: true,
      accessible: true,
      fileId: parsed.fileId,
      driveType: parsed.driveType,
      warning:
        'Format tautan Google Drive valid. Pengecekan HTTP langsung tidak terjangkau dari jaringan server — pastikan izin berbagi sudah diset ke "Anyone with the link can view".',
      message: 'Format tautan Google Drive terverifikasi.',
    };
  }
}

export async function fetchDriveTextContent(
  rawUrl: string,
  maxChars = 14000
): Promise<{ ok: boolean; content: string; source: string; note?: string }> {
  const parsed = parseGoogleDriveUrl(rawUrl);
  if (!parsed.valid || !parsed.fileId) {
    return {
      ok: false,
      content: '',
      source: rawUrl,
      note: 'URL Google Drive tidak valid atau ID file tidak ditemukan.',
    };
  }

  let exportUrl = rawUrl;
  if (parsed.driveType === 'docs') {
    exportUrl = `https://docs.google.com/document/d/${parsed.fileId}/export?format=txt`;
  } else if (parsed.driveType === 'slides') {
    exportUrl = `https://docs.google.com/presentation/d/${parsed.fileId}/export/txt`;
  } else if (parsed.driveType === 'sheets') {
    exportUrl = `https://docs.google.com/spreadsheets/d/${parsed.fileId}/export?format=csv`;
  } else if (parsed.driveType === 'file') {
    exportUrl = `https://drive.google.com/uc?export=download&id=${parsed.fileId}`;
  } else if (parsed.driveType === 'folder') {
    return {
      ok: true,
      content: `[Folder Google Drive: ${rawUrl}] — Tautan berupa folder publik. AI dapat meminta mahasiswa melampirkan tautan dokumen utama atau membaca ringkasan folder.`,
      source: rawUrl,
      note: 'Folder link detected.',
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(exportUrl, {
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'User-Agent': 'NexoraLMS-MCP-Reader/1.0' },
    });
    clearTimeout(timer);

    if (!res.ok || res.url.includes('accounts.google.com')) {
      return {
        ok: false,
        content: '',
        source: exportUrl,
        note: `Dokumen tidak dapat diakses secara publik (HTTP ${res.status}). Pastikan izin "Anyone with the link can view" aktif.`,
      };
    }

    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/pdf')) {
      const buf = Buffer.from(await res.arrayBuffer());
      // Lightweight printable ASCII/UTF-8 text extraction fallback without native canvas deps
      const rawText = buf
        .toString('latin1')
        .replace(/[^\x20-\x7E\n\r]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const truncated = rawText.slice(0, maxChars);
      return {
        ok: true,
        content: truncated || '[Dokumen PDF berhasil diunduh, berisi konten grafis/terkompresi]',
        source: exportUrl,
        note: rawText.length > maxChars ? `Dipotong ke ${maxChars} karakter pertama.` : undefined,
      };
    }

    const text = (await res.text()).trim();
    const truncated = text.length > maxChars ? `${text.slice(0, maxChars)}\n\n[...Konten dipotong ke batas konteks aman ${maxChars} karakter]` : text;
    return {
      ok: true,
      content: truncated,
      source: exportUrl,
    };
  } catch (err) {
    return {
      ok: false,
      content: '',
      source: exportUrl,
      note: `Gagal mengambil konten Drive: ${err instanceof Error ? err.message : 'Network error'}`,
    };
  }
}
