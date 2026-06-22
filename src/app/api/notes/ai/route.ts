import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// 通用 OpenAI 兼容 API 配置（通过环境变量注入）
const AI_BASE_URL = process.env.AI_BASE_URL || 'https://api.openai.com/v1';
const AI_API_KEY = process.env.AI_API_KEY || '';
const AI_MODEL = process.env.AI_MODEL || 'gpt-4o-mini';

async function callAI(messages: { role: string; content: string }[], temperature = 0.3): Promise<string> {
  const response = await fetch(`${AI_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${AI_API_KEY}`,
    },
    body: JSON.stringify({
      model: AI_MODEL,
      messages,
      temperature,
      stream: false,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`AI API 错误 (${response.status}): ${errText}`);
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content || '';
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { note_id } = body;

    if (!note_id) {
      return NextResponse.json({ error: '缺少 note_id' }, { status: 400 });
    }

    if (!AI_API_KEY) {
      return NextResponse.json(
        { error: '未配置 AI_API_KEY 环境变量，请在部署时设置' },
        { status: 500 }
      );
    }

    const client = getSupabaseClient();

    // 获取当前笔记
    const { data: note, error: noteError } = await client
      .from('notes')
      .select('id, content')
      .eq('id', note_id)
      .maybeSingle();

    if (noteError) throw new Error(`查询笔记失败: ${noteError.message}`);
    if (!note) return NextResponse.json({ error: '笔记不存在' }, { status: 404 });

    // 获取已有标签
    const { data: existingTags, error: tagsError } = await client
      .from('tags')
      .select('id, name');

    if (tagsError) throw new Error(`查询标签失败: ${tagsError.message}`);

    // 获取最近笔记用于关联分析
    const { data: recentNotes, error: recentError } = await client
      .from('notes')
      .select('id, content, summary')
      .neq('id', note_id)
      .order('created_at', { ascending: false })
      .limit(20);

    if (recentError) throw new Error(`查询最近笔记失败: ${recentError.message}`);

    // 使用通用 AI API 分析
    const existingTagNames = (existingTags || []).map((t: { name: string }) => t.name).join('、');
    const recentNotesText = (recentNotes || [])
      .map((n: { id: string; content: string; summary: string | null }, i: number) =>
        `[${i + 1}] ${n.summary || n.content.slice(0, 80)}`
      )
      .join('\n');

    const prompt = `你是一个知识管理助手。请分析以下笔记内容，完成两项任务：

**笔记内容**：
"""
${note.content}
"""

**已有标签**：${existingTagNames || '（暂无）'}

**最近笔记**：
${recentNotesText || '（暂无）'}

请返回 JSON 格式（不要包含其他文字）：
{
  "summary": "用一句话总结这条笔记的核心思想（不超过30字）",
  "tags": ["标签1", "标签2", "标签3"],
  "links": [
    { "target_note_index": 1, "reason": "关联理由（一句话）", "strength": 0.8 }
  ]
}

要求：
- summary 必须精炼，抓住核心概念
- tags 建议 2-4 个，优先复用已有标签，必要时创建新标签（用 #领域/概念 格式）
- links 仅关联真正有语义关联的笔记，strength 0-1 表示关联强度
- 如果最近笔记中没有相关笔记，links 可以为空数组`;

    const aiContent = await callAI([{ role: 'user', content: prompt }], 0.3);

    // 解析 AI 返回
    let aiResult: {
      summary: string;
      tags: string[];
      links: { target_note_index: number; reason: string; strength: number }[];
    };

    try {
      const jsonMatch = aiContent.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        aiResult = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('AI 返回格式异常');
      }
    } catch {
      return NextResponse.json({ error: 'AI 分析失败，请重试' }, { status: 500 });
    }

    // 更新笔记 summary
    if (aiResult.summary) {
      await client.from('notes').update({ summary: aiResult.summary }).eq('id', note_id);
    }

    // 处理标签
    const assignedTags: { id: string; name: string; color: string }[] = [];
    const tagColors = ['#7A9A8E', '#B8958A', '#6B7D8E', '#4A5B8C', '#C4956A'];

    for (let i = 0; i < aiResult.tags.length; i++) {
      const tagName = aiResult.tags[i].replace(/^#/, '').trim();
      if (!tagName) continue;

      // 查找已有标签
      const existingTag = (existingTags || []).find(
        (t: { name: string }) => t.name.toLowerCase() === tagName.toLowerCase()
      );

      let tagId: string;
      if (existingTag) {
        tagId = existingTag.id;
        assignedTags.push({ id: tagId, name: existingTag.name, color: tagColors[i % tagColors.length] });
      } else {
        // 创建新标签
        const { data: newTag, error: createError } = await client
          .from('tags')
          .insert({ name: tagName, color: tagColors[i % tagColors.length] })
          .select('id, name, color')
          .single();

        if (createError) {
          // 可能是并发冲突，尝试查询
          const { data: retryTag } = await client
            .from('tags')
            .select('id, name, color')
            .eq('name', tagName)
            .maybeSingle();
          if (retryTag) {
            tagId = retryTag.id;
            assignedTags.push({ id: tagId, name: retryTag.name, color: retryTag.color });
          }
          continue;
        }

        tagId = newTag.id;
        assignedTags.push({ id: tagId, name: tagName, color: tagColors[i % tagColors.length] });
      }

      // 创建笔记-标签关联（幂等）
      const { error: linkError } = await client
        .from('note_tags')
        .upsert({ note_id, tag_id: tagId }, { onConflict: 'note_id,tag_id' });

      if (linkError) {
        console.error('标签关联失败:', linkError.message);
      }
    }

    // 处理笔记关联
    const createdLinks: { target_id: string; reason: string; strength: number }[] = [];
    for (const link of aiResult.links) {
      const targetNote = (recentNotes || [])[link.target_note_index - 1];
      if (!targetNote) continue;

      // 幂等插入（双向去重）
      const sourceId = note_id;
      const targetId = targetNote.id;
      const [smaller, larger] = sourceId < targetId ? [sourceId, targetId] : [targetId, sourceId];

      const { data: existing, error: checkError } = await client
        .from('note_links')
        .select('id')
        .or(`source_note_id.eq.${smaller},source_note_id.eq.${larger}`)
        .limit(1);

      if (checkError) {
        console.error('检查关联失败:', checkError.message);
        continue;
      }

      if (!existing || existing.length === 0) {
        const { error: insertError } = await client
          .from('note_links')
          .insert({
            source_note_id: smaller,
            target_note_id: larger,
            strength: Number(link.strength.toFixed(2)),
            reason: link.reason,
          });

        if (insertError) {
          console.error('创建关联失败:', insertError.message);
        } else {
          createdLinks.push({ target_id: targetId, reason: link.reason, strength: link.strength });
        }
      }
    }

    return NextResponse.json({
      summary: aiResult.summary,
      tags: assignedTags,
      links: createdLinks,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : '未知错误';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
