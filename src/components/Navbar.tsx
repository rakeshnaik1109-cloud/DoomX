"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ACADEMIC_FIELDS } from "@/lib/physics-taxonomy";

const NAV_ITEMS = [
  { href: "/", label: "Scientists" },
  { href: "/vacancies", label: "PhD & PostDoc Vacancies" },
  { href: "/countries", label: "Global Footprint" },
  { href: "/updates", label: "Webpage Feed" },
  { href: "/watchlist", label: "Watchlist" },
  { href: "/submit", label: "Submit Lab" },
];

export function Navbar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const activeField = searchParams.get("field") || "ALL";

  async function handleSync() {
    setSyncing(true);
    setSyncNotice(null);
    try {
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ field: "ALL" }),
      });
      const data = await res.json();
      if (data.ok) {
        setSyncNotice(
          `Synced ${data.summary.scientistsAdded} profiles across ${data.summary.fieldsSynced?.length || 6} fields`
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

  function fieldHref(fieldId: string) {
    const base = pathname === "/vacancies" ? "/vacancies" : pathname === "/countries" ? "/countries" : "/";
    if (fieldId === "ALL") return base;
    return `${base}?field=${encodeURIComponent(fieldId)}`;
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
            {/* In production this needs the admin token, so it is not offered. */}
            {process.env.NODE_ENV === "development" && (
              <button
                type="button"
                id="btn-sync-sources"
                onClick={handleSync}
                disabled={syncing}
                className="btn btn-secondary btn-sm"
                title="Refresh scientists and vacancies across all academic fields"
              >
                {syncing ? "Syncing..." : "↻ Sync All Fields"}
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="field-ribbon">
        <div className="container field-ribbon-inner">
          <span className="field-ribbon-label">Academic Fields</span>
          <Link
            href={fieldHref("ALL")}
            className={`field-pill${activeField === "ALL" ? " active" : ""}`}
          >
            <span>All Disciplines</span>
          </Link>
          {ACADEMIC_FIELDS.map((field) => (
            <Link
              key={field.id}
              href={fieldHref(field.id)}
              className={`field-pill${activeField === field.id ? " active" : ""}`}
            >
              <span>{field.label}</span>
              <span className="field-pill-tag">Live</span>
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}
