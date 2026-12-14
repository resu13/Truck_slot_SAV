import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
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
  title: "TruckSlot SAV | Prise de Rendez-vous & Planning Atelier Poids Lourds",
  description:
    "Système de prise de rendez-vous en ligne et gestion de planning pour atelier SAV camions.",
  icons: {
    icon: [{ url: "/icon-192.png?v=2", type: "image/png", sizes: "192x192" }],
    apple: [{ url: "/apple-touch-icon.png?v=2", sizes: "180x180" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="fr"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#f8fafc] text-slate-900">{children}</body>
    </html>
  );
}
