"use client";

import { useState } from "react";

interface Props {
  itemType: "scientist" | "vacancy";
  itemId: string;
  initialSaved?: boolean;
  onToggle?: (saved: boolean) => void;
}

export function BookmarkButton({
  itemType,
  itemId,
  initialSaved = false,
  onToggle,
}: Props) {
  const [saved, setSaved] = useState(initialSaved);
  const [busy, setBusy] = useState(false);

  async function handleToggle() {
    setBusy(true);
    try {
      const res = await fetch("/api/watchlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "bookmark",
          itemType,
          itemId,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setSaved(Boolean(data.saved));
        onToggle?.(Boolean(data.saved));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={busy}
      className={`btn btn-sm ${saved ? "btn-primary" : "btn-secondary"}`}
      title={saved ? "Remove from Watchlist" : "Save to Watchlist"}
    >
      {saved ? "★ Saved" : "☆ Save"}
    </button>
  );
}
