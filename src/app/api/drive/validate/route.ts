import { NextRequest, NextResponse } from 'next/server';
import { validateGoogleDriveUrl } from '@/lib/drive';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const url = String(body.url || '').trim();
    if (!url) {
      return NextResponse.json(
        {
          validFormat: false,
          accessible: false,
          message: 'Tautan Google Drive tidak boleh kosong.',
        },
        { status: 400 }
      );
    }

    const result = await validateGoogleDriveUrl(url);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        validFormat: false,
        accessible: false,
        message: err instanceof Error ? err.message : 'Gagal memvalidasi tautan.',
      },
      { status: 500 }
    );
  }
}
