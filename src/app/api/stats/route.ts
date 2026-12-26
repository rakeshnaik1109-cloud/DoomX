import { NextResponse, connection } from "next/server";
import { ensureSeeded } from "@/lib/ingest/physics";
import {
  getCountryBreakdown,
  getDirectoryStats,
  getRecentWebpageUpdates,
} from "@/lib/queries";

export async function GET() {
  await connection();
  await ensureSeeded();
  const stats = getDirectoryStats();
  const countries = getCountryBreakdown();
  const updates = getRecentWebpageUpdates(15);
  return NextResponse.json({ stats, countries, updates });
}
