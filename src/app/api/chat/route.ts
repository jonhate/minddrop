import { NextRequest, NextResponse } from 'next/server';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database/supabase-client';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { question } = body;

    if (!question || typeof question !== 'string' || question.trim().length === 0) {
      return NextResponse.json({ error: '问题不能为空' }, { status: 400 });
    }

    const client = getSupabaseClient();

    // 获取所有笔记作为上下文
    const { data: notes, error: notesError } = await client
      .from('notes')
      .select('id, content, summary, created_at')
      .order('created_at', { ascending: false })
      .limit(50);

    if (notesError) throw new Error(`查询笔记失败: ${notesError.message}`);

    // 获取标签信息
    const { data: tags, error: tagsError } = await client
      .from('tags')
      .select('id, name');

    if (tagsError) throw new Error(`查询标签失败: ${tagsError.message}`);

    const { data: noteTags, error: ntError } = await client
      .from('note_tags')
      .select('note_id, tag_id');

    if (ntError) throw new Error(`查询关联失败: ${ntError.message}`);

    // 构建笔记-标签映射
    const noteTagMap: Record<string, string[]> = {};
    for (const nt of (noteTags || [])) {
      const item = nt as { note_id: string; tag_id: string };
      if (!noteTagMap[item.note_id]) noteTagMap[item.note_id] = [];
      const tag = (tags || []).find((t: { id: string; name: string }) => t.id === item.tag_id);
      if (tag) noteTagMap[item.note_id].push(tag.name);
    }

    // 构建知识上下文
    const knowledgeContext = (notes || [])
      .map((n: { id: string; content: string; summary: string | null; created_at: string }, i: number) => {
        const noteTagsList = noteTagMap[n.id] || [];
        const date = new Date(n.created_at).toLocaleDateString('zh-CN');
        return `[笔记${i + 1}] (${date}) ${noteTagsList.length > 0 ? '#' + noteTagsList.join(' #') + ' ' : ''}${n.summary || n.content.slice(0, 100)}`;
      })
      .join('\n');

    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const config = new Config();
    const llmClient = new LLMClient(config, customHeaders);

    const systemPrompt = `你是用户的"第二大脑"，一个知识管理助手。你可以访问用户的所有笔记内容。

请根据用户的知识库回答用户的问题。回答时：
1. 综合相关笔记中的观点和想法，而非简单罗列
2. 如果发现不同笔记之间存在有趣的跨领域关联，请指出
3. 回答风格：温润、有洞察力，像一位了解你思维习惯的朋友
4. 引用笔记时使用 [笔记N] 标注来源
5. 如果知识库中没有相关信息，诚实告知

用户的知识库：
${knowledgeContext}`;

    const stream = llmClient.stream(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: question },
      ],
      { model: 'doubao-seed-2-0-lite-260215', temperature: 0.7 }
    );

    const encoder = new TextEncoder();
    const readable = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of stream) {
            if (chunk.content) {
              const text = typeof chunk.content === 'string' ? chunk.content : chunk.content.toString();
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ content: text })}\n\n`));
            }
          }
          controller.enqueue(encoder.encode('data: [DONE]\n\n'));
          controller.close();
        } catch (err) {
          const message = err instanceof Error ? err.message : '流式输出错误';
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: message })}\n\n`));
          controller.close();
        }
      },
    });

    return new NextResponse(readable, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : '未知错误';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
