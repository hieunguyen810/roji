import Link from "next/link";
import type { Metadata } from "next";
import { Noto_Sans_JP, Noto_Serif_JP } from "next/font/google";
import "@/styles/globals.css";

const notoSans = Noto_Sans_JP({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-noto-sans-jp",
  display: "swap",
});

const notoSerif = Noto_Serif_JP({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-noto-serif-jp",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Roji (路地) — Step into Japan and learn Japanese",
  description:
    "Explore a Japan, click objects to learn their Japanese words, readings and meanings, then review them with SRS.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="ja"
      className={`${notoSans.variable} ${notoSerif.variable}`}
      suppressHydrationWarning
    >
      <body
        className="min-h-screen antialiased"
        suppressHydrationWarning
      >
        <header className="sticky top-0 z-40 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg)/0.85)] backdrop-blur">
          <div className="mx-auto flex max-w-[1600px] items-center justify-between px-4 py-3 sm:px-6 lg:px-8 2xl:px-10">
            <Link href="/" className="flex items-center gap-2 font-bold">
              <span className="text-xl">路</span>
              <span className="text-[rgb(var(--color-brand))]">Roji</span>
            </Link>
            <nav className="flex items-center gap-1 text-sm">
              {[
                { href: "/kanji", label: "Kanji" },
                { href: "/words", label: "Words" },
                { href: "/kana", label: "Kana" },
                { href: "/radicals", label: "Radicals" },
                { href: "/sentences", label: "Sentences" },
                { href: "/reading", label: "Reading" },
              ].map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className="rounded-md px-3 py-1.5 text-[rgb(var(--color-fg-muted))] transition-colors hover:bg-[rgb(var(--color-bg-subtle))] hover:text-[rgb(var(--color-fg))]"
                >
                  {l.label}
                </Link>
              ))}
            </nav>
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
