import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { createAnonServerClient } from '@/lib/supabase/server';
import { OAUTH_CORS_HEADERS } from '@/lib/oauth';

async function parseTokenBody(request: NextRequest): Promise<Record<string, string>> {
  const ct = request.headers.get('content-type') || '';
  const result: Record<string, string> = {};

  if (ct.includes('application/x-www-form-urlencoded')) {
    const text = await request.text();
    const params = new URLSearchParams(text);
    params.forEach((v, k) => {
      result[k] = v;
    });
  } else if (ct.includes('application/json')) {
    const json = await request.json().catch(() => ({}));
    Object.entries(json || {}).forEach(([k, v]) => {
      if (typeof v === 'string') result[k] = v;
    });
  } else {
    const text = await request.text();
    const params = new URLSearchParams(text);
    params.forEach((v, k) => {
      result[k] = v;
    });
  }

  // Optional Basic auth client_id extraction
  const authHeader = request.headers.get('authorization') || '';
  if (!result.client_id && authHeader.toLowerCase().startsWith('basic ')) {
    try {
      const decoded = Buffer.from(authHeader.slice(6).trim(), 'base64').toString('utf-8');
      const [cid] = decoded.split(':');
      if (cid) result.client_id = cid;
    } catch {
      // ignore
    }
  }

  return result;
}

function oauthError(error: string, description: string, status = 400) {
  return NextResponse.json(
    { error, error_description: description },
    {
      status,
      headers: {
        ...OAUTH_CORS_HEADERS,
        'Cache-Control': 'no-store',
        Pragma: 'no-cache',
      },
    }
  );
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseTokenBody(request);
    const grantType = body.grant_type;
    const supabase = createAnonServerClient();

    if (grantType === 'authorization_code') {
      const code = body.code || '';
      const redirectUri = body.redirect_uri || '';
      const clientId = body.client_id || '';
      const codeVerifier = body.code_verifier || '';

      if (!code || !redirectUri) {
        return oauthError('invalid_request', 'Missing required code or redirect_uri');
      }

      const codeHash = crypto.createHash('sha256').update(code).digest('hex');

      // 1. Validate PKCE challenge BEFORE consuming the code
      const { data: meta, error: metaErr } = await supabase.rpc(
        'mcp_oauth_get_code_challenge',
        { p_code_hash: codeHash }
      );

      if (metaErr || !meta) {
        return oauthError('invalid_grant', 'Invalid, used, or expired authorization code');
      }

      const challenge = String(meta.code_challenge || '');
      const method = String(meta.code_challenge_method || 'S256');

      if (challenge) {
        if (!codeVerifier) {
          return oauthError('invalid_grant', 'Missing PKCE code_verifier');
        }
        const expected =
          method === 'plain'
            ? codeVerifier
            : crypto.createHash('sha256').update(codeVerifier).digest('base64url');

        if (expected !== challenge) {
          return oauthError('invalid_grant', 'Invalid PKCE code_verifier');
        }
      }

      // 2. Mint new access_token & refresh_token (only SHA-256 hashes stored in Supabase)
      const accessToken = `lms_mcp_oauth_${crypto.randomBytes(24).toString('hex')}`;
      const accessHash = crypto.createHash('sha256').update(accessToken).digest('hex');
      const accessPrefix = `${accessToken.slice(0, 18)}...${accessToken.slice(-4)}`;

      const refreshToken = `lms_mcp_rt_${crypto.randomBytes(24).toString('hex')}`;
      const refreshHash = crypto.createHash('sha256').update(refreshToken).digest('hex');

      const { data: consumed, error: consumeErr } = await supabase.rpc(
        'mcp_oauth_consume_code',
        {
          p_code_hash: codeHash,
          p_client_id: clientId,
          p_redirect_uri: redirectUri,
          p_new_access_key_hash: accessHash,
          p_new_access_prefix: accessPrefix,
          p_new_refresh_hash: refreshHash,
        }
      );

      if (consumeErr) {
        return oauthError('invalid_grant', consumeErr.message);
      }

      return NextResponse.json(
        {
          access_token: accessToken,
          token_type: 'Bearer',
          expires_in: 86400,
          refresh_token: refreshToken,
          scope: consumed?.scope || 'mcp:tools',
        },
        {
          status: 200,
          headers: {
            ...OAUTH_CORS_HEADERS,
            'Cache-Control': 'no-store',
            Pragma: 'no-cache',
          },
        }
      );
    }

    if (grantType === 'refresh_token') {
      const refreshToken = body.refresh_token || '';
      if (!refreshToken) {
        return oauthError('invalid_request', 'Missing refresh_token');
      }

      const refreshHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
      const newAccessToken = `lms_mcp_oauth_${crypto.randomBytes(24).toString('hex')}`;
      const newAccessHash = crypto
        .createHash('sha256')
        .update(newAccessToken)
        .digest('hex');
      const newAccessPrefix = `${newAccessToken.slice(0, 18)}...${newAccessToken.slice(-4)}`;

      const { data, error } = await supabase.rpc('mcp_oauth_rotate_refresh_token', {
        p_refresh_hash: refreshHash,
        p_new_access_key_hash: newAccessHash,
        p_new_access_prefix: newAccessPrefix,
      });

      if (error) {
        return oauthError('invalid_grant', error.message);
      }

      return NextResponse.json(
        {
          access_token: newAccessToken,
          token_type: 'Bearer',
          expires_in: 86400,
          refresh_token: refreshToken,
          scope: data?.scope || 'mcp:tools',
        },
        {
          status: 200,
          headers: {
            ...OAUTH_CORS_HEADERS,
            'Cache-Control': 'no-store',
            Pragma: 'no-cache',
          },
        }
      );
    }

    return oauthError(
      'unsupported_grant_type',
      `Unsupported grant_type: ${grantType || '(empty)'}`
    );
  } catch (err) {
    return oauthError(
      'server_error',
      err instanceof Error ? err.message : 'Token exchange error',
      500
    );
  }
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: OAUTH_CORS_HEADERS });
}
