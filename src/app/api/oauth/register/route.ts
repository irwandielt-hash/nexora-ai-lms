import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { createAnonServerClient } from '@/lib/supabase/server';
import { OAUTH_CORS_HEADERS } from '@/lib/oauth';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const clientName = String(body.client_name || 'MCP AI Client').slice(0, 120);
    const redirectUris = Array.isArray(body.redirect_uris)
      ? body.redirect_uris.filter((u: unknown) => typeof u === 'string' && u.length > 0)
      : [];
    const tokenAuthMethod = String(body.token_endpoint_auth_method || 'none');

    if (redirectUris.length === 0) {
      return NextResponse.json(
        {
          error: 'invalid_redirect_uri',
          error_description: 'redirect_uris must contain at least one URI',
        },
        { status: 400, headers: OAUTH_CORS_HEADERS }
      );
    }

    const clientId = `mcp_client_${crypto.randomBytes(12).toString('hex')}`;
    const supabase = createAnonServerClient();

    const { error } = await supabase.rpc('mcp_oauth_register_client', {
      p_client_id: clientId,
      p_client_name: clientName,
      p_redirect_uris: redirectUris,
      p_token_endpoint_auth_method: tokenAuthMethod,
    });

    if (error) {
      return NextResponse.json(
        { error: 'server_error', error_description: error.message },
        { status: 500, headers: OAUTH_CORS_HEADERS }
      );
    }

    return NextResponse.json(
      {
        client_id: clientId,
        client_id_issued_at: Math.floor(Date.now() / 1000),
        client_name: clientName,
        redirect_uris: redirectUris,
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
        scope: 'mcp:tools',
      },
      { status: 201, headers: OAUTH_CORS_HEADERS }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: 'invalid_client_metadata',
        error_description:
          err instanceof Error ? err.message : 'Failed to register client',
      },
      { status: 400, headers: OAUTH_CORS_HEADERS }
    );
  }
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: OAUTH_CORS_HEADERS });
}
