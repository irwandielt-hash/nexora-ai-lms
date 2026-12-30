import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { createAnonServerClient, createClient } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const clientId = String(body.client_id || '').trim();
    const redirectUri = String(body.redirect_uri || '').trim();
    const codeChallenge = String(body.code_challenge || '').trim();
    const codeChallengeMethod = String(body.code_challenge_method || 'S256').trim();
    const state = String(body.state || '');
    const scope = String(body.scope || 'mcp:tools').trim();
    const resource = String(body.resource || '').trim();
    const clientLabel = String(body.client_label || 'Gemini / AI Connector').trim();

    const authMode = String(body.auth_mode || 'session');
    const email = String(body.email || '').trim();
    const password = String(body.password || '');
    const personalKey = String(body.personal_key || '').trim();

    if (!clientId || !redirectUri) {
      return NextResponse.json(
        { error: 'Parameter OAuth client_id dan redirect_uri wajib ada.' },
        { status: 400 }
      );
    }

    // Validate redirect_uri is a valid URL
    let redirectUrlObj: URL;
    try {
      redirectUrlObj = new URL(redirectUri);
      if (!['https:', 'http:'].includes(redirectUrlObj.protocol)) {
        throw new Error('Invalid protocol');
      }
    } catch {
      return NextResponse.json(
        { error: 'Format redirect_uri tidak valid.' },
        { status: 400 }
      );
    }

    const rawCode = `lms_code_${crypto.randomBytes(24).toString('hex')}`;
    const codeHash = crypto.createHash('sha256').update(rawCode).digest('hex');

    if (authMode === 'apikey') {
      if (!personalKey) {
        return NextResponse.json(
          { error: 'Masukkan Personal MCP API Key (lms_mcp_...) Anda.' },
          { status: 400 }
        );
      }
      const keyHash = crypto
        .createHash('sha256')
        .update(personalKey)
        .digest('hex');
      const anon = createAnonServerClient();
      const { error } = await anon.rpc('mcp_oauth_create_code', {
        p_code_hash: codeHash,
        p_client_id: clientId,
        p_redirect_uri: redirectUri,
        p_code_challenge: codeChallenge,
        p_code_challenge_method: codeChallengeMethod,
        p_scope: scope,
        p_resource: resource || null,
        p_client_label: clientLabel,
        p_existing_key_hash: keyHash,
      });

      if (error) {
        return NextResponse.json(
          { error: 'Personal MCP API Key tidak valid atau sudah dicabut.' },
          { status: 401 }
        );
      }
    } else {
      const supabase = await createClient();

      if (authMode === 'password') {
        if (!email || !password) {
          return NextResponse.json(
            { error: 'Email dan kata sandi Dosen wajib diisi.' },
            { status: 400 }
          );
        }
        const { error: signErr } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (signErr) {
          return NextResponse.json(
            { error: 'Email atau kata sandi Dosen salah.' },
            { status: 401 }
          );
        }
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        return NextResponse.json(
          { error: 'Silakan masuk menggunakan akun Dosen terlebih dahulu.' },
          { status: 401 }
        );
      }

      const { error } = await supabase.rpc('mcp_oauth_create_code', {
        p_code_hash: codeHash,
        p_client_id: clientId,
        p_redirect_uri: redirectUri,
        p_code_challenge: codeChallenge,
        p_code_challenge_method: codeChallengeMethod,
        p_scope: scope,
        p_resource: resource || null,
        p_client_label: clientLabel,
        p_existing_key_hash: null,
      });

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 403 });
      }
    }

    redirectUrlObj.searchParams.set('code', rawCode);
    if (state) {
      redirectUrlObj.searchParams.set('state', state);
    }

    return NextResponse.json({
      redirect_url: redirectUrlObj.toString(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : 'Gagal mengotorisasi permintaan OAuth.',
      },
      { status: 500 }
    );
  }
}
