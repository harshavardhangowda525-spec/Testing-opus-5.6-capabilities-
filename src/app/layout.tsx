import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";
import Shell from "@/components/Shell";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo", display: "swap" });

export const metadata: Metadata = {
  title: { default: "AETHER: infrastructure between worlds", template: "%s · AETHER" },
  description: "AETHER is a fictional aerospace company building ships, ports and settlements between Earth, the Moon and Mars.",
};
export const viewport: Viewport = { themeColor: "#000000", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={archivo.variable}>
      <body><Shell>{children}</Shell></body>
    </html>
  );
}
