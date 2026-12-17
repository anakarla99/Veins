import type { Metadata, Viewport } from "next";
import AppFrame from "../components/AppFrame";
import "./globals.css";

export const viewport: Viewport = { viewportFit: "cover", themeColor: "#faf9f4" };

export const metadata: Metadata = {
  title: "Veins · Dog care",
  description: "Ask a trusted neighbour to care for your dogs.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body><AppFrame>{children}</AppFrame></body>
    </html>
  );
}
