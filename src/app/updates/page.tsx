import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CrawlTriggerButton } from "@/components/CrawlTriggerButton";
import { ensureSeeded } from "@/lib/ingest/physics";
import { countryCodeToFlag } from "@/lib/physics-taxonomy";
import {
  getDirectoryStats,
  getLastMonitorRun,
  getRecentWebpageUpdates,
} from "@/lib/queries";

export const metadata: Metadata = {
  title: "Webpage Update Feed — DoomX Academia",
  description:
    "Chronological stream of monitored physicist webpages, verified lab profiles, and newly detected PhD, PostDoc, and Master openings.",
};

async function UpdatesContent() {
  await connection();
  await ensureSeeded();
  const stats = getDirectoryStats();
  const updates = getRecentWebpageUpdates(40);
  const lastMonitor = getLastMonitorRun();

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <div className="hero-top">
            <div>
              <div className="hero-kicker">
                Phase 3 · Self-Hosted Continuous Monitor
              </div>
              <h1 className="page-title">
                Lab Webpage Updates &amp; Newly Detected Openings
              </h1>
              <p className="page-subtitle">
                Tracking {stats.total_scientists} physicist webpages and open
                academic announcements ({stats.recent_updates_count} events logged).
                Runs locally via <code>npm run crawl</code>, GitHub Actions cron, or
                on-demand below—no Google Cloud required.
              </p>
            </div>
            <Link href="/submit" className="btn btn-secondary">
              + Add Webpage to Monitor
            </Link>
          </div>

          <div
            className="panel"
            style={{
              marginTop: "20px",
              display: "flex",
              flexDirection: "column",
              gap: "12px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                flexWrap: "wrap",
              }}
            >
              <div>
                <strong>Autonomous Webpage Diff Crawler</strong>
                <div className="mono-meta" style={{ marginTop: "3px" }}>
                  {lastMonitor
                    ? `Last run: ${String(lastMonitor.finished_at || lastMonitor.started_at).slice(0, 19).replace("T", " ")} UTC · ${String(lastMonitor.notes || "")}`
                    : "Ready to run first conditional ETag / SHA-256 diff scan across registered lab URLs."}
                </div>
              </div>
            </div>
            <CrawlTriggerButton limit={6} />
          </div>
        </div>
      </section>

      <main className="main-content">
        <div className="container">
          <div className="cards-stack">
            {updates.map((u) => (
              <article key={u.id} className="vacancy-card">
                <div className="card-top">
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      flexWrap: "wrap",
                    }}
                  >
                    <span className="update-type">
                      {u.update_type.replace("_", " ")}
                    </span>
                    <Link
                      href={`/scientists/${encodeURIComponent(u.scientist_id)}`}
                      className="scientist-name"
                      style={{ fontSize: "1.08rem" }}
                    >
                      {u.scientist_name}
                    </Link>
                    {u.institution_name && (
                      <span className="tag">{u.institution_name}</span>
                    )}
                    {u.country_code && (
                      <span className="country-badge">
                        {countryCodeToFlag(u.country_code)} {u.country_code}
                      </span>
                    )}
                  </div>
                  <span className="mono-meta">{u.detected_at.slice(0, 10)}</span>
                </div>

                <p style={{ fontSize: "0.92rem", color: "var(--text-secondary)" }}>
                  {u.summary}
                </p>

                <div className="card-footer">
                  <a
                    href={u.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-link"
                  >
                    Source URL ↗
                  </a>
                  <Link
                    href={`/scientists/${encodeURIComponent(u.scientist_id)}`}
                    className="btn btn-secondary btn-sm"
                  >
                    Inspect Scientist Profile →
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </main>
    </>
  );
}

export default function UpdatesPage() {
  return (
    <Suspense
      fallback={
        <main className="main-content">
          <div className="container">
            <div className="panel">Loading webpage updates...</div>
          </div>
        </main>
      }
    >
      <UpdatesContent />
    </Suspense>
  );
}
