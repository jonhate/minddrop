import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    const { data: note, error } = await client
      .from('notes')
      .select('id, content, summary, created_at, updated_at')
      .eq('id', id)
      .maybeSingle();

    if (error) throw new Error(`查询笔记失败: ${error.message}`);
    if (!note) return NextResponse.json({ error: '笔记不存在' }, { status: 404 });

    // 获取标签
    const { data: tagRelations, error: tagRelError } = await client
      .from('note_tags')
      .select('tags(id, name, color)')
      .eq('note_id', id);

    if (tagRelError) throw new Error(`查询标签失败: ${tagRelError.message}`);

    const tags = (tagRelations || [])
      .map((rel: unknown) => {
        const r = rel as { tags: { id: string; name: string; color: string } | { id: string; name: string; color: string }[] };
        return Array.isArray(r.tags) ? r.tags[0] : r.tags;
      })
      .filter(Boolean);

    // 获取关联笔记
    const { data: links, error: linksError } = await client
      .from('note_links')
      .select('source_note_id, target_note_id, strength, reason')
      .or(`source_note_id.eq.${id},target_note_id.eq.${id}`)
      .order('strength', { ascending: false })
      .limit(10);

    if (linksError) throw new Error(`查询关联失败: ${linksError.message}`);

    const linkedNoteIds = (links || [])
      .map((l: { source_note_id: string; target_note_id: string }) =>
        l.source_note_id === id ? l.target_note_id : l.source_note_id
      );

    let linkedNotes: { id: string; content: string; summary: string | null }[] = [];
    if (linkedNoteIds.length > 0) {
      const { data: lnData, error: lnError } = await client
        .from('notes')
        .select('id, content, summary')
        .in('id', linkedNoteIds);

      if (lnError) throw new Error(`查询关联笔记失败: ${lnError.message}`);
      linkedNotes = (lnData || []).map((ln: { id: string; content: string; summary: string | null }) => {
        const link = (links || []).find(
          (l: { source_note_id: string; target_note_id: string }) =>
            l.source_note_id === ln.id || l.target_note_id === ln.id
        );
        return {
          ...ln,
          strength: link ? (link as { strength: number }).strength : 0,
          reason: link ? (link as { reason: string | null }).reason : null,
        };
      });
    }

    return NextResponse.json({
      note: { ...note, tags, linked_notes: linkedNotes },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : '未知错误';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;
    const body = await request.json();
    const { content, summary } = body;

    const updates: Record<string, string> = { updated_at: new Date().toISOString() };
    if (content !== undefined) updates.content = content;
    if (summary !== undefined) updates.summary = summary;

    const { data, error } = await client
      .from('notes')
      .update(updates)
      .eq('id', id)
      .select('id, content, summary, created_at, updated_at')
      .single();

    if (error) throw new Error(`更新笔记失败: ${error.message}`);

    return NextResponse.json({ note: data });
  } catch (err) {
    const message = err instanceof Error ? err.message : '未知错误';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const client = getSupabaseClient();
    const { id } = await params;

    const { error } = await client.from('notes').delete().eq('id', id);

    if (error) throw new Error(`删除笔记失败: ${error.message}`);

    return NextResponse.json({ success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : '未知错误';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
