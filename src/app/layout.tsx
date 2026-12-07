import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import "./amin-v4.css";
import { Providers } from "@/components/providers";

const vazirmatn = localFont({
  src: "../../node_modules/@fontsource-variable/vazirmatn/files/vazirmatn-arabic-wght-normal.woff2",
  variable: "--font-vazirmatn",
  display: "swap",
  weight: "100 900",
});

export const metadata: Metadata = {
  title: "آموزش عالی آزاد امین",
  description: "سامانه مدیریت ارتباط با مشتری مؤسسه آموزش عالی آزاد امین",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <body className={`${vazirmatn.className} antialiased bg-background text-foreground`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
