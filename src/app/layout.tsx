import type { Metadata } from "next";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fruit Archive — 과일 아카이브",
  description:
    "세상에는 아직 맛보지 못한 과일이 많다. 국내 유통 과일 품종, 특징, 유통 이력과 자동 수집 데이터를 기록하는 과일 아카이브.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body>
        <SiteHeader />
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
