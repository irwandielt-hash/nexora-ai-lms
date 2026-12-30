import { NextRequest, NextResponse } from 'next/server';
import {
  buildProtectedResourceMetadata,
  getPublicOrigin,
  OAUTH_CORS_HEADERS,
} from '@/lib/oauth';

export async function GET(request: NextRequest) {
  const origin = getPublicOrigin(request);
  return NextResponse.json(buildProtectedResourceMetadata(origin), {
    status: 200,
    headers: {
      ...OAUTH_CORS_HEADERS,
      'Cache-Control': 'public, max-age=300',
    },
  });
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: OAUTH_CORS_HEADERS });
}
