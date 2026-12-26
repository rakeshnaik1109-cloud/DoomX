"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

interface CrawlOutcomeItem {
  scientistId: string;
  scientistName: string;
  url: string;
  status: string;
  vacanciesDetected: number;
  summary: string;
}

interface Props {
  scientistId?: string;
  limit?: number;
  label?: string;
  variant?: "primary" | "secondary";
}

export function CrawlTriggerButton({
  scientistId,
  limit = 6,
  label,
  variant = "primary",
}: Props) {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [isError, setIsError] = useState(false);
  const [resultText, setResultText] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<CrawlOutcomeItem[]>([]);

  async function handleCrawl() {
    setRunning(true);
    setIsError(false);
    setResultText(null);
    setOutcomes([]);
    try {
      const res = await fetch("/api/crawl", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(scientistId ? { scientistId } : { limit }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setIsError(true);
        setResultText(data.error || "Crawl check failed");
      } else {
        const s = data.summary;
        setResultText(
          `Checked ${s.checked} page(s): ${s.changed} updated, ${s.unchanged} unchanged, ${s.vacanciesExtracted} opening(s) extracted.`
        );
        setOutcomes(s.outcomes || []);
        router.refresh();
      }
    } catch {
      setIsError(true);
      setResultText("Network error during webpage check.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
      <div>
        <button
          type="button"
          id={scientistId ? "btn-crawl-single" : "btn-crawl-batch"}
          onClick={handleCrawl}
          disabled={running}
          className={`btn ${variant === "primary" ? "btn-primary" : "btn-secondary"}`}
        >
          {running
            ? "Checking webpage(s)..."
            : label || (scientistId ? "↻ Check Webpage Now" : "↻ Run Webpage Monitor Now")}
        </button>
      </div>

      {resultText && (
        <div
          className={`alert ${isError ? "alert-error" : "alert-success"}`}
          style={{ fontSize: "0.84rem" }}
        >
          <div>{resultText}</div>
          {outcomes.length > 0 && !scientistId && (
            <ul style={{ marginTop: "8px", paddingLeft: "18px" }}>
              {outcomes.map((o) => (
                <li key={o.scientistId}>
                  <strong>{o.scientistName}</strong> ({o.status}): {o.summary}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
