import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { BookmarkButton } from "@/components/BookmarkButton";
import { ClaimProfileDrawer } from "@/components/ClaimProfileDrawer";
import { CrawlTriggerButton } from "@/components/CrawlTriggerButton";
import { OutreachEmailDraft } from "@/components/OutreachEmailDraft";
import { ensureSeeded } from "@/lib/ingest/physics";
import { countryCodeToFlag, isDirectFacultyOrLabUrl } from "@/lib/physics-taxonomy";
import { getScientistById, getWatchlistData } from "@/lib/queries";

interface PageProps {
  params: Promise<{ id: string }>;
}

async function ScientistProfileContent({ params }: PageProps) {
  await connection();
  await ensureSeeded();
  const { id } = await params;
  const decodedId = decodeURIComponent(id);
  const data = getScientistById(decodedId);

  if (!data) {
    notFound();
  }

  const { scientist, vacancies, updates, snapshot } = data;
  const cookieStore = await cookies();
  const sessionKey = cookieStore.get("doomx_uid")?.value || "";
  const bookmarkedIds = sessionKey
    ? new Set(getWatchlistData(sessionKey).bookmarkedIds)
    : new Set<string>();

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <div style={{ marginBottom: "14px" }}>
            <Link href="/" className="inline-link">
              ← Back to Global Scientist Directory
            </Link>
          </div>

          <div className="hero-top">
            <div>
              <div className="hero-kicker">
                {scientist.primary_field} ·{" "}
                {countryCodeToFlag(scientist.country_code)} {scientist.country}
                {scientist.city ? ` · ${scientist.city}` : ""}
              </div>
              <h1 className="page-title">{scientist.name}</h1>
              <p className="page-subtitle">
                {scientist.title} at{" "}
                <strong>{scientist.institution_name || "Research Institute"}</strong>
              </p>

              <div className="tags-row" style={{ marginTop: "14px" }}>
                {scientist.subfields.map((sf) => (
                  <Link
                    key={sf}
                    href={`/?field=${encodeURIComponent(scientist.primary_field)}&subfield=${encodeURIComponent(sf)}`}
                    className="tag"
                  >
                    {sf}
                  </Link>
                ))}
                {scientist.arxiv_categories.map((cat) => (
                  <span key={cat} className="mono-meta tag">
                    arXiv:{cat}
                  </span>
                ))}
              </div>
            </div>

            <div className="card-links">
              <BookmarkButton
                itemType="scientist"
                itemId={scientist.id}
                initialSaved={bookmarkedIds.has(`scientist:${scientist.id}`)}
              />
              {(() => {
                const directUrl = scientist.lab_url || scientist.homepage_url;
                return isDirectFacultyOrLabUrl(directUrl) && directUrl ? (
                  <a
                    href={directUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-primary"
                  >
                    Lab / Faculty Page ↗
                  </a>
                ) : null;
              })()}
              {scientist.email && scientist.email_kind !== "shared" && (
                <a
                  href={`mailto:${scientist.email}`}
                  className="btn btn-secondary"
                >
                  ✉ {scientist.email}
                </a>
              )}
              {scientist.orcid && (
                <a
                  href={`https://orcid.org/${scientist.orcid}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary"
                >
                  ORCID ↗
                </a>
              )}
              {scientist.inspire_id && (
                <a
                  href={`https://inspirehep.net/authors/${scientist.inspire_id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary"
                >
                  INSPIRE-HEP ↗
                </a>
              )}
            </div>
          </div>
        </div>
      </section>

      <main className="main-content">
        <div className="container detail-grid">
          <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            <section className="panel">
              <h2 className="panel-title">Research Overview</h2>
              <p style={{ color: "var(--text-secondary)" }}>
                {scientist.research_summary ||
                  `Active research scientist in ${scientist.subfields.join(", ")} at ${scientist.institution_name}.`}
              </p>
            </section>

            <section className="panel">
              <h2 className="panel-title">
                Open &amp; Tracked Vacancies ({vacancies.length})
              </h2>
              {vacancies.length === 0 ? (
                <p style={{ color: "var(--text-muted)", fontSize: "0.9rem" }}>
                  No active PhD, PostDoc, or Master listings detected for this profile
                  yet. Webpage monitoring remains active for future openings.
                </p>
              ) : (
                <div className="cards-stack">
                  {vacancies.map((vac) => (
                    <article key={vac.id} className="timeline-item">
                      <div className="timeline-head">
                        <div className="tags-row">
                          <span
                            className={`degree-badge degree-${vac.degree_level.split(" ")[0]}`}
                          >
                            {vac.degree_level}
                          </span>
                          <span className="tag">{vac.subfield}</span>
                        </div>
                        <span className="mono-meta">
                          {vac.status !== "open"
                            ? "Closed"
                            : vac.deadline
                              ? `Deadline: ${vac.deadline}`
                              : ""}
                        </span>
                      </div>
                      <h3
                        style={{
                          fontFamily: "var(--font-serif), serif",
                          fontSize: "1.12rem",
                          marginBottom: "6px",
                        }}
                      >
                        {vac.title}
                      </h3>
                      <p
                        style={{
                          fontSize: "0.87rem",
                          color: "var(--text-secondary)",
                          marginBottom: "10px",
                        }}
                      >
                        {vac.description}
                      </p>
                      <div className="card-links">
                        <BookmarkButton
                          itemType="vacancy"
                          itemId={vac.id}
                          initialSaved={bookmarkedIds.has(`vacancy:${vac.id}`)}
                        />
                        {vac.apply_url && (
                          <a
                            href={vac.apply_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-primary btn-sm"
                          >
                            View Announcement / Apply ↗
                          </a>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <OutreachEmailDraft
              professorName={scientist.name}
              institution={scientist.institution_name}
              field={scientist.primary_field}
              subfield={scientist.subfields[0] || scientist.primary_field}
              email={scientist.email}
              sharedEmail={scientist.email_kind === "shared"}
              researchSummary={scientist.research_summary}
            />
          </div>

          <aside style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            <section className="panel">
              <h2 className="panel-title">Profile &amp; Monitor Metadata</h2>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "0.88rem" }}>
                <div>
                  <div className="filter-label">Webpage Monitor Status</div>
                  <div className="monitor-status" style={{ marginTop: "4px" }}>
                    <span className="status-dot" />
                    <span>{scientist.webpage_status.toUpperCase()}</span>
                    {snapshot?.last_status_code ? (
                      <span>· HTTP {snapshot.last_status_code}</span>
                    ) : null}
                  </div>
                </div>
                {scientist.email && (
                  <div>
                    <div className="filter-label">
                      {scientist.email_kind === "shared" ? "Office Email (Shared)" : "Academic Contact"}
                    </div>
                    <a href={`mailto:${scientist.email}`} className="inline-link">
                      {scientist.email}
                    </a>
                  </div>
                )}
                {scientist.orcid && (
                  <div>
                    <div className="filter-label">ORCID iD</div>
                    <span className="mono-meta">{scientist.orcid}</span>
                  </div>
                )}
                <div>
                  <div className="filter-label">Source Registry</div>
                  <span className="mono-meta">{scientist.source}</span>
                </div>
                {scientist.last_crawled_at && (
                  <div>
                    <div className="filter-label">Last Checked</div>
                    <span className="mono-meta">
                      {scientist.last_crawled_at.slice(0, 10)}
                    </span>
                  </div>
                )}
                {snapshot?.discovered_links && snapshot.discovered_links.length > 0 && (
                  <div>
                    <div className="filter-label">Discovered Lab Subpages</div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "4px", marginTop: "4px" }}>
                      {snapshot.discovered_links.map((link) => (
                        <a
                          key={link}
                          href={link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-link"
                          style={{ fontSize: "0.78rem", wordBreak: "break-all" }}
                        >
                          {link} ↗
                        </a>
                      ))}
                    </div>
                  </div>
                )}
                <div style={{ marginTop: "6px", display: "flex", flexDirection: "column", gap: "8px" }}>
                  {process.env.NODE_ENV === "development" && (
                    <CrawlTriggerButton
                      scientistId={scientist.id}
                      variant="secondary"
                      label="↻ Check Webpage Now"
                    />
                  )}
                  <ClaimProfileDrawer
                    scientistId={scientist.id}
                    initialTitle={scientist.title}
                    initialLabUrl={scientist.lab_url || scientist.homepage_url || ""}
                    initialEmail={scientist.email || ""}
                    initialOrcid={scientist.orcid || ""}
                    initialSummary={scientist.research_summary || ""}
                  />
                </div>
              </div>
            </section>

            <section className="panel">
              <h2 className="panel-title">Webpage Update Log</h2>
              {updates.length === 0 ? (
                <p style={{ fontSize: "0.86rem", color: "var(--text-muted)" }}>
                  No changes recorded yet.
                </p>
              ) : (
                <div className="timeline">
                  {updates.map((u) => (
                    <div key={u.id} className="timeline-item">
                      <div className="timeline-head">
                        <span className="update-type">
                          {u.update_type.replaceAll("_", " ")}
                        </span>
                        <span className="mono-meta">{u.detected_at.slice(0, 10)}</span>
                      </div>
                      <p style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                        {u.summary}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </aside>
        </div>
      </main>
    </>
  );
}

export default function ScientistDetailPage(props: PageProps) {
  return (
    <Suspense
      fallback={
        <main className="main-content">
          <div className="container">
            <div className="panel">Loading scientist profile...</div>
          </div>
        </main>
      }
    >
      <ScientistProfileContent params={props.params} />
    </Suspense>
  );
}
