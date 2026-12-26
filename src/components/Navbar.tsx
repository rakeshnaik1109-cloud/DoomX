"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { ACADEMIC_FIELDS } from "@/lib/physics-taxonomy";

const NAV_ITEMS = [
  { href: "/", label: "Scientists" },
  { href: "/vacancies", label: "PhD & PostDoc Vacancies" },
  { href: "/countries", label: "Global Footprint" },
  { href: "/updates", label: "Webpage Feed" },
  { href: "/submit", label: "Submit Lab" },
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  async function handleSync() {
    setSyncing(true);
    setSyncNotice(null);
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      const data = await res.json();
      if (data.ok) {
        setSyncNotice(
          `Synced ${data.summary.scientistsAdded} profiles & ${data.summary.vacanciesAdded} vacancies`
        );
        router.refresh();
      } else {
        setSyncNotice("Sync error — please retry");
      }
    } catch {
      setSyncNotice("Network error during sync");
    } finally {
      setSyncing(false);
      setTimeout(() => setSyncNotice(null), 5000);
    }
  }

  return (
    <>
      <header className="site-header">
        <div className="container header-inner">
          <Link href="/" className="brand" id="nav-brand">
            <span className="brand-mark">D</span>
            <span className="brand-text">
              <span className="brand-name">DoomX Academia</span>
              <span className="brand-sub">Global Scientist &amp; Vacancy Index</span>
            </span>
          </Link>

          <nav className="nav-links" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => {
              const isActive =
                item.href === "/"
                  ? pathname === "/" || pathname.startsWith("/scientists")
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`nav-link${isActive ? " active" : ""}`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="header-actions">
            {syncNotice && <span className="mono-meta">{syncNotice}</span>}
            <button
              type="button"
              id="btn-sync-sources"
              onClick={handleSync}
              disabled={syncing}
              className="btn btn-secondary btn-sm"
              title="Refresh live physics scientists and vacancies from INSPIRE-HEP & ORCID"
            >
              {syncing ? "Syncing..." : "↻ Sync Live Data"}
            </button>
          </div>
        </div>
      </header>

      <div className="field-ribbon">
        <div className="container field-ribbon-inner">
          <span className="field-ribbon-label">Discipline Scope</span>
          {ACADEMIC_FIELDS.map((field) => (
            <span
              key={field.id}
              className={`field-pill${field.status === "active" ? " active" : ""}`}
            >
              <span>{field.label}</span>
              <span className="field-pill-tag">
                {field.status === "active" ? "Live" : "Roadmap"}
              </span>
            </span>
          ))}
        </div>
      </div>
    </>
  );
}
