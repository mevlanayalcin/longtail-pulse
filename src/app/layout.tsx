import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Lora } from "next/font/google";
import "@solana/wallet-adapter-react-ui/styles.css";
import "./globals.css";
import { WalletShell } from "@/components/WalletShell";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const lora = Lora({
  subsets: ["latin"],
  variable: "--font-newsreader",
});
const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
});

export const metadata: Metadata = {
  title: "LongTail Pulse — Solana Launchpad Survival, Capital Rotation & Research Studio",
  description:
    "Live Solana DEX survival observatory, sector capital rotation tracker, embeddable widgets, and publication-ready research cards powered by CoinGecko Analyst API.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${lora.variable} ${jetbrains.variable}`}>
      <body className="min-h-screen antialiased">
        <WalletShell>{children}</WalletShell>
      </body>
    </html>
  );
}
