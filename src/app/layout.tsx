import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Fruit Archive — 과일 아카이브 (Phase 1 연동 검증)",
  description: "세상에는 아직 맛보지 못한 과일이 많다. 데이터 기반 과일 아카이브.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body
        style={{
          margin: 0,
          backgroundColor: "#FAF7F2",
          color: "#1F2421",
          fontFamily:
            'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        }}
      >
        {children}
      </body>
    </html>
  );
}
