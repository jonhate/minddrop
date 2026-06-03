import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

export async function GET() {
  try {
    const client = getSupabaseClient();

    // 获取所有笔记
    const { data: notes, error: notesError } = await client
      .from('notes')
      .select('id, content, summary');

    if (notesError) throw new Error(`查询笔记失败: ${notesError.message}`);

    // 获取所有标签
    const { data: tags, error: tagsError } = await client
      .from('tags')
      .select('id, name, color');

    if (tagsError) throw new Error(`查询标签失败: ${tagsError.message}`);

    // 获取笔记-标签关联
    const { data: noteTags, error: ntError } = await client
      .from('note_tags')
      .select('note_id, tag_id');

    if (ntError) throw new Error(`查询关联失败: ${ntError.message}`);

    // 获取笔记间关联
    const { data: links, error: linksError } = await client
      .from('note_links')
      .select('source_note_id, target_note_id, strength, reason');

    if (linksError) throw new Error(`查询关联失败: ${linksError.message}`);

    // 构建图数据
    const noteNodes = (notes || []).map((n: { id: string; content: string; summary: string | null }) => ({
      id: n.id,
      type: 'note' as const,
      label: n.summary || n.content.slice(0, 50),
      content: n.content,
    }));

    const tagNodes = (tags || []).map((t: { id: string; name: string; color: string }) => ({
      id: `tag-${t.id}`,
      type: 'tag' as const,
      label: t.name,
      color: t.color,
    }));

    const noteTagEdges = (noteTags || []).map((nt: { note_id: string; tag_id: string }) => ({
      source: nt.note_id,
      target: `tag-${nt.tag_id}`,
      type: 'tag_link' as const,
    }));

    const noteLinkEdges = (links || []).map((l: { source_note_id: string; target_note_id: string; strength: string; reason: string | null }) => ({
      source: l.source_note_id,
      target: l.target_note_id,
      type: 'note_link' as const,
      strength: parseFloat(l.strength),
      reason: l.reason,
    }));

    return NextResponse.json({
      nodes: [...noteNodes, ...tagNodes],
      edges: [...noteTagEdges, ...noteLinkEdges],
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : '未知错误';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
