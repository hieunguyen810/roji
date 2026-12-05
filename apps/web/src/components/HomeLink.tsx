import Link from "next/link";

export default function HomeLink() {
  return (
    <Link
      href="/"
      className="btn btn-ghost btn-sm mb-6 inline-flex"
      aria-label="Go to home page"
    >
      <svg
        aria-hidden="true"
        width="14"
        height="14"
        viewBox="0 0 16 16"
        fill="currentColor"
      >
        <path d="M8 1L1 8l7 7M1 8h14" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
      Home
    </Link>
  );
}