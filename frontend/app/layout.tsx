import type { Metadata } from "next";
import { AppHeader } from "@/components/AppNav";
import { AuthProvider } from "@/components/AuthProvider";
import { BottomNav } from "@/components/BottomNav";
import { GenieLaunchProvider } from "@/components/GenieLaunchContext";
import "./globals.css";

export const metadata: Metadata = {
  title: "Twiggy Tadka — Safe AI Food Ordering",
  description:
    "AI food ordering across 6 Indian cities with backend-enforced diet, allergen, budget, and confirmation guards.",
  icons: {
    icon: [
      { url: "/images/brand/twiggy-favicon.svg", type: "image/svg+xml" },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased pb-24 lg:pb-0">
        <AuthProvider>
          <GenieLaunchProvider>
            <AppHeader />
            {children}
            <BottomNav />
          </GenieLaunchProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
