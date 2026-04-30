import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";
import { Toaster } from "sonner";
import GlobalNotificationListener from "@/components/GlobalNotificationListener";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "مزادنا — منصة المزادات الآنية",
  description: "منصة مزادات إلكترونية فورية مبنية بـ Next.js و Supabase",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl">
      <body className={`${inter.className} bg-[#eef2f8] min-h-screen`}>
        <Navbar />
        {/* DISTRIBUTED SYSTEMS: Topic-Based Pub-Sub listener — always active */}
        <GlobalNotificationListener />
        {children}
        <Toaster
          position="top-left"
          toastOptions={{
            style: { background: "#fff", color: "#1e293b", border: "1px solid #BBCAE1" },
          }}
        />
      </body>
    </html>
  );
}
