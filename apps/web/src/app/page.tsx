import Link from "next/link";

export default function Home() {
  const sections = [
    { href: "/kanji",    label: "漢字",    sublabel: "Kanji",    color: "from-indigo-500 to-violet-500" },
    { href: "/words",    label: "単語",    sublabel: "Words",    color: "from-emerald-500 to-teal-500" },
    { href: "/kana",     label: "かな",    sublabel: "Kana",     color: "from-sky-500 to-cyan-500" },
    { href: "/radicals", label: "部首",    sublabel: "Radicals", color: "from-amber-500 to-orange-500" },
    { href: "/sentences", label: "文",      sublabel: "Sentences", color: "from-rose-500 to-pink-500" },
    { href: "/reading",  label: "読",      sublabel: "Reading",  color: "from-fuchsia-500 to-purple-500" },
  ];

  return (
    <main className="page-wide">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[rgb(var(--color-brand-light))] via-[rgb(var(--color-bg))] to-[rgb(var(--color-bg-subtle))] px-6 py-16 text-center sm:px-12">
        <div className="relative z-10 space-y-4">
          <p className="text-xs font-semibold tracking-widest uppercase text-[rgb(var(--color-brand))]">
            Roji · 路地
          </p>
          <h1 className="text-5xl font-bold tracking-tight sm:text-6xl">
            Learn Japanese<br />
            <span className="bg-gradient-to-r from-[rgb(var(--color-brand))] to-violet-500 bg-clip-text text-transparent">
              by Reading
            </span>
          </h1>
          <p className="mx-auto max-w-md text-[rgb(var(--color-fg-muted))]">
            Step into a Japan. Click anything to learn its word, reading, and meaning.
          </p>
          <div className="mt-6">
            <a href="/explore" className="btn btn-primary btn-lg">
              Step into Japan →
            </a>
          </div>
        </div>
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[rgb(var(--color-brand)/0.15)] blur-3xl" />
        <div className="pointer-events-none absolute -left-16 -bottom-16 h-64 w-64 rounded-full bg-violet-400/20 blur-3xl" />
      </section>

      {/* Nav cards */}
      <nav
        aria-label="Main sections"
        className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6"
      >
        {sections.map((s) => (
          <Link
            key={s.href}
            href={s.href}
            className="group card-interactive relative overflow-hidden"
          >
            <div
              className={`absolute inset-0 bg-gradient-to-br ${s.color} opacity-0 transition-opacity duration-300 group-hover:opacity-10`}
            />
            <div className="relative flex flex-col items-center gap-2 py-6">
              <span
                className={`bg-gradient-to-br ${s.color} bg-clip-text text-4xl font-serif text-transparent`}
              >
                {s.label}
              </span>
              <span className="text-xs font-medium text-[rgb(var(--color-fg-subtle))]">
                {s.sublabel}
              </span>
            </div>
          </Link>
        ))}
      </nav>

      {/* Quick stats */}
      <section className="mt-10 grid gap-4 sm:grid-cols-3">
        {[
          { label: "Kanji", value: "13,108" },
          { label: "Words", value: "23,087" },
          { label: "Sentences", value: "25,980" },
        ].map((s) => (
          <div key={s.label} className="card text-center">
            <div className="text-3xl font-bold text-[rgb(var(--color-brand))]">
              {s.value}
            </div>
            <div className="text-xs text-[rgb(var(--color-fg-muted))]">{s.label}</div>
          </div>
        ))}
      </section>
    </main>
  );
}
