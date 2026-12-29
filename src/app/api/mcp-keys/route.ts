import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { createClient } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: prof } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    if (prof?.role !== 'lecturer') {
      return NextResponse.json(
        { error: 'Hanya dosen yang dapat membuat MCP API Key.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const label = String(body.label || '').trim() || 'Gemini / ChatGPT MCP Key';

    // Generate personal MCP key prefixed with lms_mcp_ and store ONLY SHA-256 hash
    const rawSecret = `lms_mcp_${crypto.randomBytes(24).toString('hex')}`;
    const keyHash = crypto.createHash('sha256').update(rawSecret).digest('hex');
    const keyPrefix = `${rawSecret.slice(0, 14)}...${rawSecret.slice(-4)}`;

    const { data, error } = await supabase
      .from('mcp_api_keys')
      .insert({
        lecturer_id: user.id,
        label,
        key_prefix: keyPrefix,
        key_hash: keyHash,
      })
      .select('id, label, key_prefix, created_at')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    // Raw key is returned ONCE upon creation and never stored in plaintext
    return NextResponse.json({
      key: data,
      raw_api_key: rawSecret,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal membuat MCP key.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const id = request.nextUrl.searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Parameter id wajib diisi.' }, { status: 400 });
    }

    const { error } = await supabase
      .from('mcp_api_keys')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', id)
      .eq('lecturer_id', user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ revoked: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal mencabut kunci.' },
      { status: 500 }
    );
  }
}
