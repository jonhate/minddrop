import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// 通用 OpenAI 兼容 API 配置（通过环境变量注入）
const AI_BASE_URL = process.env.AI_BASE_URL || 'https://api.openai.com/v1';
const AI_API_KEY = process.env.AI_API_KEY || '';
const AI_MODEL = process.env.AI_MODEL || 'gpt-4o-mini';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { question } = body;

    if (!question || typeof question !== 'string' || question.trim().length === 0) {
      return NextResponse.json({ error: '问题不能为空' }, { status: 400 });
    }

    if (!AI_API_KEY) {
      return NextResponse.json(
        { error: '未配置 AI_API_KEY 环境变量，请在部署时设置' },
        { status: 500 }
      );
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

    const systemPrompt = `你是用户的"第二大脑"，一个知识管理助手。你可以访问用户的所有笔记内容。

请根据用户的知识库回答用户的问题。回答时：
1. 综合相关笔记中的观点和想法，而非简单罗列
2. 如果发现不同笔记之间存在有趣的跨领域关联，请指出
3. 回答风格：温润、有洞察力，像一位了解你思维习惯的朋友
4. 引用笔记时使用 [笔记N] 标注来源
5. 如果知识库中没有相关信息，诚实告知

用户的知识库：
${knowledgeContext}`;

    // 调用 OpenAI 兼容 API（流式）
    const aiResponse = await fetch(`${AI_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${AI_API_KEY}`,
      },
      body: JSON.stringify({
        model: AI_MODEL,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: question },
        ],
        temperature: 0.7,
        stream: true,
      }),
    });

    if (!aiResponse.ok) {
      const errText = await aiResponse.text();
      throw new Error(`AI API 错误 (${aiResponse.status}): ${errText}`);
    }

    // 将 OpenAI SSE 流转换为统一格式
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();

    const readable = new ReadableStream({
      async start(controller) {
        try {
          const reader = aiResponse.body?.getReader();
          if (!reader) {
            controller.enqueue(encoder.encode('data: [DONE]\n\n'));
            controller.close();
            return;
          }

          let buffer = '';
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed || !trimmed.startsWith('data: ')) continue;

              const data = trimmed.slice(6);
              if (data === '[DONE]') {
                controller.enqueue(encoder.encode('data: [DONE]\n\n'));
                controller.close();
                return;
              }

              try {
                const parsed = JSON.parse(data);
                const content = parsed.choices?.[0]?.delta?.content;
                if (content) {
                  controller.enqueue(
                    encoder.encode(`data: ${JSON.stringify({ content })}\n\n`)
                  );
                }
              } catch {
                // 忽略解析错误
              }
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
