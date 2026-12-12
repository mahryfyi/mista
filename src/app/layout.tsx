import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { DESCRIPTION, HOME_TITLE, OPEN_GRAPH, PAGE_COLOUR, SITE_NAME } from "@/lib/site";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: HOME_TITLE,
  description: DESCRIPTION,
  applicationName: SITE_NAME,
  // The name under the iPhone home-screen icon. Not "capable": see manifest.ts.
  appleWebApp: { capable: false, title: SITE_NAME },
  openGraph: { ...OPEN_GRAPH, title: HOME_TITLE },
};

export const viewport: Viewport = { themeColor: PAGE_COLOUR };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en-GB"
      data-theme="light"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
