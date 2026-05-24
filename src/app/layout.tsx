import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "Alvaro Arriagada | Backing Tracks",
  description: "Personal backing tracks player for Alvaro Arriagada",
  icons: { icon: "/favicon.ico" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${inter.variable} h-full`}>
      <body className="min-h-screen bg-black text-gray-100 antialiased">
        {children}
      </body>
    </html>
  );
}
