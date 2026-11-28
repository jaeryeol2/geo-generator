import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'GEO Generator',
  description:
    '레거시 통 이미지 상세페이지를 GEO(Generative Engine Optimization) 및 SEO에 최적화된 시맨틱 테이블과 Schema.org 구조화 데이터로 변환합니다.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans">
        {children}
      </body>
    </html>
  );
}
