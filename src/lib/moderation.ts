import crypto from "node:crypto";
import { getDb } from "./db";
import {
  claimScientistProfile,
  createCommunitySubmission,
  type ClaimProfileInput,
  type CommunitySubmissionInput,
} from "./queries";

/**
 * Nothing the public sends in changes the directory directly. It waits here
 * until the site owner approves it (`npm run moderate`, or the admin API).
 */
export type ModerationKind = "claim" | "submission";

export interface ModerationItem {
  id: string;
  kind: ModerationKind;
  scientist_id: string | null;
  payload: Record<string, unknown>;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  reviewed_at: string | null;
}

const MAX_PENDING = 1000;

interface Row extends Omit<ModerationItem, "payload"> {
  payload: string;
}

const parse = (r: Row): ModerationItem => ({ ...r, payload: JSON.parse(r.payload) });

export function queueForReview(
  kind: ModerationKind,
  payload: object,
  scientistId: string | null = null
): { id: string } | { error: string } {
  const db = getDb();
  const pending =
    db.prepare(`SELECT COUNT(*) AS c FROM moderation_queue WHERE status = 'pending'`).get<{ c: number }>()
      ?.c ?? 0;
  if (pending >= MAX_PENDING) {
    return { error: "The review queue is full. Please try again in a few days." };
  }
  const id = `mod_${crypto.randomBytes(8).toString("hex")}`;
  db.prepare(
    `INSERT INTO moderation_queue (id, kind, scientist_id, payload, created_at) VALUES (?, ?, ?, ?, ?)`
  ).run(id, kind, scientistId, JSON.stringify(payload), new Date().toISOString());
  return { id };
}

export function listModerationQueue(status = "pending"): ModerationItem[] {
  return getDb()
    .prepare(`SELECT * FROM moderation_queue WHERE status = ? ORDER BY created_at ASC LIMIT 200`)
    .all<Row>(status)
    .map(parse);
}

export function reviewModerationItem(
  id: string,
  decision: "approve" | "reject"
): { ok: true; scientistId: string | null } | { ok: false; error: string } {
  const db = getDb();
  const row = db.prepare(`SELECT * FROM moderation_queue WHERE id = ?`).get<Row>(id);
  if (!row) return { ok: false, error: "No such item." };
  if (row.status !== "pending") return { ok: false, error: `Already ${row.status}.` };

  let scientistId = row.scientist_id;
  if (decision === "approve") {
    const { payload } = parse(row);
    if (row.kind === "claim") {
      if (!scientistId || !claimScientistProfile(scientistId, payload as ClaimProfileInput)) {
        return { ok: false, error: "The profile no longer exists." };
      }
    } else {
      scientistId = createCommunitySubmission(
        payload as unknown as CommunitySubmissionInput
      ).scientistId;
    }
  }
  db.prepare(
    `UPDATE moderation_queue SET status = ?, scientist_id = ?, reviewed_at = ? WHERE id = ?`
  ).run(decision === "approve" ? "approved" : "rejected", scientistId, new Date().toISOString(), id);
  return { ok: true, scientistId };
}

/** Imports overwrite profiles with directory data; approved edits win. */
export function reapplyApprovedClaims() {
  const rows = getDb()
    .prepare(
      `SELECT * FROM moderation_queue WHERE kind = 'claim' AND status = 'approved' ORDER BY reviewed_at ASC`
    )
    .all<Row>();
  for (const row of rows) {
    if (row.scientist_id) {
      claimScientistProfile(row.scientist_id, parse(row).payload as ClaimProfileInput, { log: false });
    }
  }
}
