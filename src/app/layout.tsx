import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "EstateFlow — Real estate workspace",
  description:
    "Your connected real estate workspace for leads, property matches, site visits, and intelligent follow-ups.",
  icons: { icon: "/estateflow.svg" },
};
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
