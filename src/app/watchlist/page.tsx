import type { Metadata } from "next";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { WatchlistClient } from "@/components/WatchlistClient";
import { ensureSeeded } from "@/lib/ingest/physics";
import { getWatchlistData, searchScientists } from "@/lib/queries";

export const metadata: Metadata = {
  title: "Watchlist & Custom Vacancy Alerts — DoomX Academia",
  description:
    "Manage saved scientists, bookmarked PhD/PostDoc/Master vacancies, and custom RSS/JSON alert rules across academic disciplines.",
};

async function WatchlistContent() {
  await connection();
  await ensureSeeded();

  const cookieStore = await cookies();
  const sessionKey = cookieStore.get("doomx_uid")?.value || "";
  const initialData = sessionKey
    ? getWatchlistData(sessionKey)
    : { scientists: [], vacancies: [], alerts: [], bookmarkedIds: [] };

  const countries = searchScientists({ limit: 1 }).facets.countries;

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <div className="hero-kicker">Personal Research Workspace</div>
          <h1 className="page-title">Watchlist &amp; Custom Vacancy Alerts</h1>
          <p className="page-subtitle">
            Bookmark scientists and open positions across disciplines, and create
            custom search alert rules with live RSS feeds.
          </p>
        </div>
      </section>

      <main className="main-content">
        <div className="container">
          <WatchlistClient
            initialData={initialData}
            availableCountries={countries}
          />
        </div>
      </main>
    </>
  );
}

export default function WatchlistPage() {
  return (
    <Suspense
      fallback={
        <main className="main-content">
          <div className="container">
            <div className="panel">Loading Watchlist &amp; Alerts...</div>
          </div>
        </main>
      }
    >
      <WatchlistContent />
    </Suspense>
  );
}
