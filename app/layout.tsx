import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Veins · Dog care",
  description: "Ask a trusted neighbour to care for your dogs.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
