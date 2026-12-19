"use client";

import { usePathname, useRouter } from "next/navigation";

/** Header search affordance: opens the home palette on `/`, otherwise jumps to Explore. */
export default function HeaderSearchButton() {
  const pathname = usePathname();
  const router = useRouter();

  function onClick() {
    if (pathname === "/") {
      window.dispatchEvent(new CustomEvent("roji:open-search"));
    } else {
      router.push("/explore");
    }
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Search places and words"
      className="btn btn-ghost btn-sm gap-1.5 whitespace-nowrap"
    >
      <span aria-hidden="true" className="text-sm leading-none">
        ⌕
      </span>
      <span className="hidden sm:inline">Search</span>
      <kbd className="hidden rounded border border-[rgb(var(--color-border))] px-1 text-[10px] text-[rgb(var(--color-fg-subtle))] md:inline">
        ⌘K
      </kbd>
    </button>
  );
}
