'use client';

import { useState, useRef, useEffect } from 'react';
import { Send, X } from 'lucide-react';

interface NoteInputProps {
  onSubmit: (content: string) => void;
  onCancel: () => void;
}

export function NoteInput({ onSubmit, onCancel }: NoteInputProps) {
  const [content, setContent] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  const handleSubmit = () => {
    const trimmed = content.trim();
    if (!trimmed) return;
    onSubmit(trimmed);
    setContent('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      handleSubmit();
    }
    if (e.key === 'Escape') {
      onCancel();
    }
  };

  return (
    <div className="animate-fade-in">
      <div className="rounded-lg border border-border bg-card p-4 space-y-3">
        <textarea
          ref={textareaRef}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="此刻的想法..."
          rows={4}
          className="w-full bg-transparent text-foreground placeholder:text-muted-foreground/50 resize-none outline-none text-base leading-relaxed font-serif"
        />
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>⌘ + Enter 保存 · Esc 取消</span>
          <div className="flex items-center gap-2">
            <button
              onClick={onCancel}
              className="px-3 py-1.5 rounded-md hover:bg-secondary transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
            <button
              onClick={handleSubmit}
              disabled={!content.trim()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-primary-foreground hover:opacity-90 transition-opacity disabled:opacity-40"
            >
              <Send className="w-3.5 h-3.5" />
              <span>保存</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
