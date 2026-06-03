import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

export async function GET() {
  try {
    const client = getSupabaseClient();

    const { data: tags, error } = await client
      .from('tags')
      .select('id, name, color')
      .order('name');

    if (error) throw new Error(`查询标签失败: ${error.message}`);

    return NextResponse.json({ tags: tags || [] });
  } catch (err) {
    const message = err instanceof Error ? err.message : '未知错误';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
