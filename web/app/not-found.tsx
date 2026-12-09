import Link from "next/link";

/** A 404 that names the three pages, rather than Next's default (D-039). */
export default function NotFound() {
  return (
    <>
      <h1 className="text-3xl font-semibold">That page does not exist</h1>
      <p className="mt-2 text-muted-fg">
        There are three: rank a file of leads, score one lead by hand, or read how the model
        was measured.
      </p>
      <nav aria-label="Pages" className="mt-6 flex flex-wrap gap-4">
        {[
          ["/rank", "Rank leads"],
          ["/try", "Try one lead"],
          ["/model", "Model card"],
        ].map(([href, label]) => (
          <Link
            key={href}
            href={href}
            className="inline-flex min-h-11 items-center rounded-control border-2 border-primary px-6 py-3 font-semibold text-primary transition-colors hover:bg-primary hover:text-on-primary"
          >
            {label}
          </Link>
        ))}
      </nav>
    </>
  );
}
