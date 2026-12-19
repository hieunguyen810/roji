"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import CommandPalette, {
  type PalettePlace,
  type PaletteWord,
} from "@/components/CommandPalette";

type Props = {
  places: PalettePlace[];
  vocab: PaletteWord[];
};

/** Search button + ⌘K palette for the home page; results deep-link into Explore. */
export default function HomeSearch({ places, vocab }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(true);
      }
    }
    function onOpenRequest() {
      setOpen(true);
    }
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("roji:open-search", onOpenRequest);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("roji:open-search", onOpenRequest);
    };
  }, []);

  function goPlace(id: string) {
    router.push(`/explore?scene=${encodeURIComponent(id)}`);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn btn-ghost btn-lg gap-2"
        aria-label="Search places and words"
      >
        <span aria-hidden="true">⌕</span>
        Search places &amp; words
        <kbd className="rounded border border-[rgb(var(--color-border))] px-1.5 py-0.5 text-[10px] text-[rgb(var(--color-fg-subtle))]">
          ⌘K
        </kbd>
      </button>
      <CommandPalette
        open={open}
        onClose={() => setOpen(false)}
        places={places}
        currentPlaceId=""
        vocab={vocab}
        onGoPlace={goPlace}
        onOpenWord={(placeId) => goPlace(placeId)}
      />
    </>
  );
}
