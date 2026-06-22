# AGENTS.md — MindDrop

## 项目概览

MindDrop 是一个"第二大脑"工具：极简输入 + AI 驱动的知识网络。核心理念是"思考的伙伴"而非"存储的仓库"。

### 版本技术栈

- **Framework**: Next.js 16 (App Router)
- **Core**: React 19
- **Language**: TypeScript 5
- **UI 组件**: shadcn/ui (基于 Radix UI)
- **Styling**: Tailwind CSS 4
- **可视化**: D3.js v7 (力导向图)
- **数据库**: Supabase (PostgREST)
- **AI**: 通用 OpenAI 兼容 API（支持 OpenAI / 豆包 / DeepSeek / 通义千问等）

## 目录结构

```
├── public/                    # 静态资源
├── scripts/                   # 构建与启动脚本
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── notes/         # 笔记 CRUD
│   │   │   │   ├── route.ts   # GET (列表) / POST (创建)
│   │   │   │   ├── [id]/route.ts  # GET/PUT/DELETE 单条笔记
│   │   │   │   └── ai/route.ts    # POST AI 分析（标签+关联）
│   │   │   ├── tags/route.ts  # GET 标签列表
│   │   │   ├── graph/route.ts # GET 知识图谱数据
│   │   │   └── chat/route.ts  # POST 对话式问答（SSE 流式）
│   │   ├── components/        # 页面组件
│   │   │   ├── note-input.tsx     # 极简输入框
│   │   │   ├── note-list.tsx      # 笔记列表
│   │   │   ├── knowledge-graph.tsx # D3 力导向图
│   │   │   └── chat-panel.tsx     # AI 对话面板
│   │   ├── globals.css        # 全局样式 + Design Tokens
│   │   ├── layout.tsx         # 根布局
│   │   └── page.tsx           # 主页面（三 Tab）
│   ├── components/ui/         # Shadcn UI 组件库
│   ├── hooks/                 # 自定义 Hooks
│   ├── lib/                   # 工具库
│   └── storage/database/      # 数据库层
│       ├── supabase-client.ts # Supabase 客户端（service_role_key）
│       └── shared/schema.ts   # Drizzle Schema 定义
├── DESIGN.md                  # 设计规范
├── .coze                      # 构建/运行配置
└── package.json
```

## 环境变量

部署前需配置以下环境变量（参考 `.env.example`）：

| 变量名 | 说明 | 必填 |
|--------|------|------|
| `LLM_API_KEY` | 大模型 API Key | 是 |
| `LLM_BASE_URL` | API Base URL（默认 OpenAI） | 否 |
| `LLM_MODEL` | 模型 ID（默认 `gpt-4o-mini`） | 否 |
| `COZE_SUPABASE_URL` | Supabase 项目 URL | 是 |
| `COZE_SUPABASE_SERVICE_ROLE_KEY` | Supabase Service Role Key | 是 |

**支持的 LLM 提供商**：OpenAI、豆包（火山引擎）、DeepSeek、通义千问等所有 OpenAI 兼容 API。

## 构建和测试命令

```bash
pnpm dev          # 开发环境（端口 5000，HMR）
pnpm build        # 生产构建
pnpm start        # 生产启动
pnpm ts-check     # TypeScript 类型检查
pnpm lint         # ESLint 检查
```

## 数据库

### 表结构

| 表名 | 说明 | 关键字段 |
|------|------|---------|
| `notes` | 笔记 | id, content, summary, created_at |
| `tags` | 标签 | id, name, color |
| `note_tags` | 笔记-标签关联 | note_id, tag_id (联合主键) |
| `note_links` | 笔记间 AI 关联 | source_note_id, target_note_id, strength, reason |

### 操作规范

- 所有 CRUD 通过 Supabase SDK (`client.from()`)，不用 Drizzle ORM 查询
- 字段名 snake_case，必须检查 `{ data, error }`
- `.delete()` / `.update()` 必须带 filter
- RLS 已启用（场景 A：公开读写，service_role_key 绕过）

## API 接口清单

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/notes` | 笔记列表（支持 ?search= & ?tag_id=） |
| POST | `/api/notes` | 创建笔记 `{content}` |
| GET | `/api/notes/[id]` | 笔记详情（含标签+关联） |
| PUT | `/api/notes/[id]` | 更新笔记 |
| DELETE | `/api/notes/[id]` | 删除笔记 |
| POST | `/api/notes/ai` | AI 分析 `{note_id}` → 自动标签+关联 |
| GET | `/api/tags` | 标签列表 |
| GET | `/api/graph` | 知识图谱数据（nodes + edges） |
| POST | `/api/chat` | 对话式问答（SSE 流式）`{question}` |

## 设计规范

详见 `DESIGN.md`。核心要点：
- 色彩：暖纸色背景 `#FAF8F5`，松烟墨文字 `#1C1C1C`，蓝靛强调 `#4A5B8C`
- 字体：中文 Noto Serif SC，西文 Inter
- 动效：缓慢从容，`cubic-bezier(0.4, 0, 0.2, 1)`，200-400ms
- 布局：单栏居中，最大宽度 680px

## 常见问题修复

### 数据库表找不到
如果 API 返回 "Could not find the table in the schema cache"，通过 `exec_sql` 工具手动创建表，因为 `coze-coding-ai db upgrade` 有时不会正确同步 Drizzle schema。

### 知识图谱类型错误
D3 的 `SimulationNodeDatum` 接口需要 `x?`, `y?`, `fx?`, `fy?`, `vx?`, `vy?` 字段。GraphNode 应 `extends SimulationNodeDatum`，drag 事件中直接操作 `d.fx/d.fy`。
