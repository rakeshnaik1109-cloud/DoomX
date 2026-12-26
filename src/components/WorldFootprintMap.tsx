"use client";

import Link from "next/link";
import { useState } from "react";
import { COUNTRY_CENTROIDS, countryCodeToFlag } from "@/lib/physics-taxonomy";
import type { CountrySummary } from "@/lib/queries";

interface Props {
  countries: CountrySummary[];
}

function projectLatLng(lat: number, lng: number) {
  const x = ((lng + 180) / 360) * 900;
  const y = ((90 - lat) / 180) * 420;
  return { x, y };
}

export function WorldFootprintMap({ countries }: Props) {
  const mapped = countries
    .map((c) => {
      const geo = COUNTRY_CENTROIDS[c.country_code];
      if (!geo) return null;
      const { x, y } = projectLatLng(geo.lat, geo.lng);
      return { ...c, x, y, region: geo.region };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const [selectedCode, setSelectedCode] = useState<string | null>(
    mapped[0]?.country_code || null
  );
  const selected = mapped.find((m) => m.country_code === selectedCode) || mapped[0];

  return (
    <div className="panel" style={{ marginBottom: "24px" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
          flexWrap: "wrap",
          marginBottom: "12px",
        }}
      >
        <div>
          <h2 className="panel-title" style={{ marginBottom: "4px" }}>
            Global Research Activity Map
          </h2>
          <p style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>
            Click any country marker to inspect indexed scientists and open PhD /
            PostDoc / Master openings.
          </p>
        </div>
        {selected && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              flexWrap: "wrap",
              background: "var(--bg-canvas)",
              border: "1px solid var(--border-subtle)",
              borderRadius: "var(--radius-md)",
              padding: "8px 12px",
            }}
          >
            <strong>
              {countryCodeToFlag(selected.country_code)} {selected.country}
            </strong>
            <span className="mono-meta">
              {selected.scientists_count} scientists · {selected.open_vacancies_count} open
            </span>
            <Link
              href={`/?country=${selected.country_code}`}
              className="inline-link"
            >
              Scientists →
            </Link>
            <Link
              href={`/vacancies?country=${selected.country_code}`}
              className="inline-link"
            >
              Vacancies →
            </Link>
          </div>
        )}
      </div>

      <div
        style={{
          width: "100%",
          overflowX: "auto",
          background: "#f4f6f9",
          borderRadius: "var(--radius-md)",
          border: "1px solid var(--border-subtle)",
        }}
      >
        <svg
          viewBox="0 0 900 420"
          role="img"
          aria-label="World map of indexed scientists and open academic vacancies"
          style={{ width: "100%", height: "auto", display: "block", minWidth: "560px" }}
        >
          {/* Equator & Latitude/Longitude reference lines */}
          <line x1="0" y1="210" x2="900" y2="210" stroke="#dde3ec" strokeWidth="1" strokeDasharray="4 4" />
          <line x1="450" y1="0" x2="450" y2="420" stroke="#dde3ec" strokeWidth="1" strokeDasharray="4 4" />
          <line x1="0" y1="105" x2="900" y2="105" stroke="#e6ebf2" strokeWidth="1" />
          <line x1="0" y1="315" x2="900" y2="315" stroke="#e6ebf2" strokeWidth="1" />

          {/* Simplified clean continental silhouettes */}
          <g fill="#e4dfd5" stroke="#cfc8ba" strokeWidth="1">
            {/* North America */}
            <path d="M 95,70 L 235,55 L 275,95 L 265,145 L 220,175 L 185,205 L 145,190 L 110,130 Z" />
            {/* South America */}
            <path d="M 245,220 L 315,245 L 330,300 L 295,375 L 265,380 L 250,315 L 235,255 Z" />
            {/* Europe */}
            <path d="M 415,75 L 515,65 L 545,105 L 510,145 L 445,148 L 415,120 Z" />
            {/* Africa */}
            <path d="M 420,165 L 515,165 L 555,220 L 525,315 L 480,340 L 445,290 L 415,220 Z" />
            {/* Asia */}
            <path d="M 530,65 L 775,70 L 810,135 L 760,195 L 675,215 L 605,210 L 555,175 L 535,120 Z" />
            {/* Oceania */}
            <path d="M 720,265 L 815,270 L 825,335 L 755,345 L 715,310 Z" />
          </g>

          {/* Country Markers */}
          {mapped.map((m) => {
            const isSelected = m.country_code === selected?.country_code;
            const radius = Math.min(18, 6 + Math.sqrt(m.scientists_count) * 2.2);
            return (
              <g
                key={m.country_code}
                style={{ cursor: "pointer" }}
                onClick={() => setSelectedCode(m.country_code)}
              >
                <circle
                  cx={m.x}
                  cy={m.y}
                  r={radius + 4}
                  fill={isSelected ? "rgba(27, 77, 137, 0.22)" : "rgba(27, 77, 137, 0.1)"}
                />
                <circle
                  cx={m.x}
                  cy={m.y}
                  r={radius}
                  fill={isSelected ? "#133866" : "#1b4d89"}
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
                <text
                  x={m.x}
                  y={m.y + 3.5}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="700"
                  fill="#ffffff"
                  fontFamily="monospace"
                >
                  {m.country_code}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
