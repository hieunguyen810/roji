import Link from "next/link";
import ReadingArticle from "@/components/ReadingArticle";
import type { Reading } from "@/lib/reading";

const API = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

async function fetchJSON<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export default async function ReadingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const p = await params;
  const reading = await fetchJSON<Reading>(
    `${API}/api/v1/learning/readings/${encodeURIComponent(p.id)}`
  );

  if (!reading) {
    return (
      <main className="page">
        <div className="empty-state">
          <span className="empty-state-icon">?</span>
          <p className="empty-state-text">Reading not found.</p>
          <Link href="/reading" className="btn btn-ghost btn-sm mt-2">
            ← Back to Reading
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="page-wide">
      <Link
        href="/reading"
        className="btn btn-ghost btn-sm mb-6 inline-flex"
        aria-label="Go back to reading"
      >
        <svg
          aria-hidden="true"
          width="14"
          height="14"
          viewBox="0 0 16 16"
          fill="currentColor"
        >
          <path
            d="M8 1L1 8l7 7M1 8h14"
            stroke="currentColor"
            strokeWidth="1.5"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        Back to Reading
      </Link>

      <ReadingArticle reading={reading} />
    </main>
  );
}
