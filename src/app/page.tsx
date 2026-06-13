'use client';

import { useState, useEffect, useCallback } from 'react';
import { Plus, Network, MessageCircle, Sparkles, Loader2 } from 'lucide-react';
import { NoteInput } from './components/note-input';
import { NoteList } from './components/note-list';
import { KnowledgeGraph } from './components/knowledge-graph';
import { ChatPanel } from './components/chat-panel';
import { ErrorBoundary } from './components/error-boundary';

interface Note {
  id: string;
  content: string;
  summary: string | null;
  created_at: string;
  updated_at: string;
  tags: { id: string; name: string; color: string }[];
}

type Tab = 'notes' | 'graph' | 'chat';

export default function Home() {
  const [activeTab, setActiveTab] = useState<Tab>('notes');
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [showInput, setShowInput] = useState(false);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);

  const fetchNotes = useCallback(async () => {
    try {
      const res = await fetch('/api/notes');
      const data = await res.json();
      if (data.notes) setNotes(data.notes);
    } catch (err) {
      console.error('获取笔记失败:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotes();
  }, [fetchNotes]);

  const handleCreateNote = async (content: string) => {
    const res = await fetch('/api/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content }),
    });
    const data = await res.json();
    if (data.note) {
      // 确保 tags 字段始终存在
      const noteWithTags = { ...data.note, tags: data.note.tags || [] };
      setNotes((prev) => [noteWithTags, ...prev]);
      setShowInput(false);

      // 自动触发 AI 分析（非阻塞，失败不影响页面）
      setAnalyzingId(data.note.id);
      fetch('/api/notes/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note_id: data.note.id }),
      })
        .then(() => fetchNotes())
        .catch((err) => console.error('AI 分析失败:', err))
        .finally(() => setAnalyzingId(null));
    }
  };

  const handleDeleteNote = async (id: string) => {
    await fetch(`/api/notes/${id}`, { method: 'DELETE' });
    setNotes((prev) => prev.filter((n) => n.id !== id));
  };

  const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: 'notes', label: '笔记', icon: <Sparkles className="w-4 h-4" /> },
    { key: 'graph', label: '网络', icon: <Network className="w-4 h-4" /> },
    { key: 'chat', label: '对话', icon: <MessageCircle className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-background">
      {/* 顶部导航 */}
      <header className="sticky top-0 z-10 bg-background/80 backdrop-blur-sm border-b border-border">
        <div className="max-w-2xl mx-auto px-6 h-14 flex items-center justify-between">
          <h1 className="text-lg font-semibold text-foreground font-serif tracking-wide">
            MindDrop
          </h1>
          <nav className="flex items-center gap-1">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm transition-colors duration-200 ${
                  activeTab === tab.key
                    ? 'bg-secondary text-foreground'
                    : 'text-muted-foreground hover:text-foreground hover:bg-secondary/50'
                }`}
              >
                {tab.icon}
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            ))}
          </nav>
        </div>
      </header>

      {/* 主内容区 */}
      <main className="max-w-2xl mx-auto px-6 py-8">
        {/* 笔记视图 */}
        {activeTab === 'notes' && (
          <ErrorBoundary>
            <div className="space-y-8">
              {/* 输入区域 */}
              {!showInput ? (
                <button
                  onClick={() => setShowInput(true)}
                  className="w-full flex items-center gap-3 px-5 py-4 rounded-lg border border-dashed border-border text-muted-foreground hover:text-foreground hover:border-primary/40 transition-all duration-200 group"
                >
                  <Plus className="w-5 h-5 group-hover:text-primary transition-colors" />
                  <span className="text-sm">写下此刻的想法...</span>
                </button>
              ) : (
                <NoteInput
                  onSubmit={handleCreateNote}
                  onCancel={() => setShowInput(false)}
                />
              )}

              {/* 笔记列表 */}
              {loading ? (
                <div className="flex justify-center py-16">
                  <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                </div>
              ) : notes.length === 0 ? (
                <div className="text-center py-16">
                  <p className="text-muted-foreground text-sm">
                    还没有笔记。写下你的第一个想法吧。
                  </p>
                </div>
              ) : (
                <NoteList
                  notes={notes}
                  analyzingId={analyzingId}
                  onDelete={handleDeleteNote}
                />
              )}
            </div>
          </ErrorBoundary>
        )}

        {/* 知识网络视图 */}
        {activeTab === 'graph' && (
          <ErrorBoundary>
            <KnowledgeGraph />
          </ErrorBoundary>
        )}

        {/* 对话视图 */}
        {activeTab === 'chat' && (
          <ErrorBoundary>
            <ChatPanel />
          </ErrorBoundary>
        )}
      </main>
    </div>
  );
}
