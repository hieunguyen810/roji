"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import HeaderSearchButton from "@/components/home/HeaderSearchButton";

/**
 * Global header — hidden on /explore so Places mode is a full-bleed,
 * immersive stage (the scene HUD carries home/search there instead).
 */
export default function SiteHeader() {
  const pathname = usePathname();
  if (pathname?.startsWith("/explore")) return null;

  return (
    <header className="sticky top-0 z-40 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg)/0.85)] backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between px-4 py-3 sm:px-6 lg:px-8 2xl:px-10">
        <Link href="/" className="flex shrink-0 items-center gap-2 font-bold">
          <span className="text-xl">路</span>
          <span className="text-[rgb(var(--color-brand))]">Roji</span>
        </Link>
        <div className="flex min-w-0 items-center gap-1 sm:gap-2">
          <HeaderSearchButton />
          <nav
            aria-label="Primary"
            className="flex min-w-0 items-center gap-1 overflow-x-auto whitespace-nowrap text-sm [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <Link
              href="/explore"
              className="rounded-md bg-[rgb(var(--color-brand-light))] px-3 py-1.5 font-semibold text-[rgb(var(--color-brand))] transition-colors hover:bg-[rgb(var(--color-brand))] hover:text-white"
            >
              Explore
            </Link>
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
      </div>
    </header>
  );
}
