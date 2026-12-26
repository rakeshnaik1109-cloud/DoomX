import Link from "next/link";

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div>
          <strong>DoomX Academia</strong> — Unified Global Scientist Directory &amp;
          Academic Vacancy Tracker (Physics Edition)
        </div>
        <div className="card-links">
          <Link href="/" className="inline-link">
            Scientists
          </Link>
          <span>·</span>
          <Link href="/vacancies" className="inline-link">
            PhD / PostDoc / Master Openings
          </Link>
          <span>·</span>
          <Link href="/countries" className="inline-link">
            Countries
          </Link>
          <span>·</span>
          <Link href="/submit" className="inline-link">
            Register Lab Page
          </Link>
        </div>
      </div>
    </footer>
  );
}
