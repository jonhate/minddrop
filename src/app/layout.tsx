import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'MindDrop — 你的第二大脑',
    template: '%s | MindDrop',
  },
  description: '极简记录，AI 驱动的知识网络。像呼吸一样自然地捕捉每一个想法。',
  keywords: ['笔记', '知识管理', 'AI', '第二大脑', '思维导图'],
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased min-h-screen">
        {children}
      </body>
    </html>
  );
}
