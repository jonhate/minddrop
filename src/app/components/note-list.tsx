'use client';

import { useState } from 'react';
import { Trash2, Loader2, Sparkles, ChevronDown, ChevronUp } from 'lucide-react';

interface Note {
  id: string;
  content: string;
  summary: string | null;
  created_at: string;
  updated_at: string;
  tags: { id: string; name: string; color: string }[];
}

interface NoteListProps {
  notes: Note[];
  analyzingId: string | null;
  onDelete: (id: string) => void;
}

export function NoteList({ notes, analyzingId, onDelete }: NoteListProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    const now = new Date();
    const diff = now.getTime() - d.getTime();
    const mins = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (mins < 1) return '刚刚';
    if (mins < 60) return `${mins} 分钟前`;
    if (hours < 24) return `${hours} 小时前`;
    if (days < 7) return `${days} 天前`;
    return d.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
  };

  return (
    <div className="space-y-3">
      {notes.map((note, index) => {
        if (!note || !note.id) return null;
        const isExpanded = expandedId === note.id;
        const isAnalyzing = analyzingId === note.id;

        return (
          <div
            key={note.id}
            className="animate-fade-in group"
            style={{ animationDelay: `${index * 50}ms` }}
          >
            <div className="rounded-lg border border-border bg-card hover:border-primary/20 transition-colors duration-200">
              <div className="p-4">
                {/* 摘要行 */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    {note.summary ? (
                      <p className="text-sm text-foreground font-medium leading-relaxed line-clamp-2">
                        {note.summary}
                      </p>
                    ) : (
                      <p className="text-sm text-foreground leading-relaxed line-clamp-2">
                        {note.content}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {isAnalyzing && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" />
                    )}
                    <button
                      onClick={() => setExpandedId(isExpanded ? null : note.id)}
                      className="p-1 rounded hover:bg-secondary transition-colors"
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5 text-muted-foreground" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
                      )}
                    </button>
                  </div>
                </div>

                {/* 标签 */}
                {note.tags && note.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2.5">
                    {note.tags.map((tag) => (
                      <span
                        key={tag.id}
                        className="inline-flex items-center px-2 py-0.5 rounded-full text-xs"
                        style={{
                          backgroundColor: tag.color + '18',
                          color: tag.color,
                        }}
                      >
                        {tag.name}
                      </span>
                    ))}
                  </div>
                )}

                {/* 底部信息 */}
                <div className="flex items-center justify-between mt-3 pt-2 border-t border-border/50">
                  <span className="text-xs text-muted-foreground/70">
                    {formatDate(note.created_at)}
                  </span>
                  <button
                    onClick={() => onDelete(note.id)}
                    className="p-1 rounded opacity-0 group-hover:opacity-100 hover:bg-destructive/10 transition-all"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-muted-foreground hover:text-destructive" />
                  </button>
                </div>
              </div>

              {/* 展开全文 */}
              {isExpanded && (
                <div className="px-4 pb-4 pt-0 border-t border-border/30">
                  <p className="text-sm text-foreground/80 leading-relaxed whitespace-pre-wrap mt-3 font-serif">
                    {note.content}
                  </p>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
