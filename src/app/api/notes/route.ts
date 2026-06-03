import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

interface Note {
  id: string;
  content: string;
  summary: string | null;
  created_at: string;
  updated_at: string;
  tags?: { id: string; name: string; color: string }[];
}

export async function GET(request: NextRequest) {
  try {
    const client = getSupabaseClient();
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search') || '';
    const tagId = searchParams.get('tag_id') || '';

    // 获取笔记列表
    let query = client
      .from('notes')
      .select('id, content, summary, created_at, updated_at')
      .order('created_at', { ascending: false })
      .limit(100);

    if (search) {
      query = query.ilike('content', `%${search}%`);
    }

    if (tagId) {
      // 先获取该标签下的 note_id 列表
      const { data: noteTagData, error: noteTagError } = await client
        .from('note_tags')
        .select('note_id')
        .eq('tag_id', tagId);

      if (noteTagError) throw new Error(`查询标签关联失败: ${noteTagError.message}`);

      const noteIds = (noteTagData || []).map((nt: { note_id: string }) => nt.note_id);
      if (noteIds.length > 0) {
        query = query.in('id', noteIds);
      } else {
        return NextResponse.json({ notes: [] });
      }
    }

    const { data: notes, error } = await query;

    if (error) throw new Error(`查询笔记失败: ${error.message}`);

    // 获取所有笔记的标签
    const allNoteIds = (notes || []).map((n: Note) => n.id);
    let noteTagsMap: Record<string, { id: string; name: string; color: string }[]> = {};

    if (allNoteIds.length > 0) {
      const { data: tagRelations, error: tagRelError } = await client
        .from('note_tags')
        .select('note_id, tags(id, name, color)')
        .in('note_id', allNoteIds);

      if (tagRelError) throw new Error(`查询标签关联失败: ${tagRelError.message}`);

      for (const rel of (tagRelations || [])) {
        const nt = rel as { note_id: string; tags: { id: string; name: string; color: string } | { id: string; name: string; color: string }[] };
        if (!noteTagsMap[nt.note_id]) noteTagsMap[nt.note_id] = [];
        const tagData = Array.isArray(nt.tags) ? nt.tags[0] : nt.tags;
        if (tagData) {
          noteTagsMap[nt.note_id].push(tagData);
        }
      }
    }

    const result = (notes || []).map((note: Note) => ({
      ...note,
      tags: noteTagsMap[note.id] || [],
    }));

    return NextResponse.json({ notes: result });
  } catch (err) {
    const message = err instanceof Error ? err.message : '未知错误';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();
    const { content } = body;

    if (!content || typeof content !== 'string' || content.trim().length === 0) {
      return NextResponse.json({ error: '内容不能为空' }, { status: 400 });
    }

    const { data, error } = await client
      .from('notes')
      .insert({ content: content.trim() })
      .select('id, content, summary, created_at, updated_at')
      .single();

    if (error) throw new Error(`创建笔记失败: ${error.message}`);

    return NextResponse.json({ note: data }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : '未知错误';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
