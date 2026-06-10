import crypto from "node:crypto";

// XXXXX-XXXXX-XXXXX-XXXXX format
export function generateKey(prefix = "") {
  const grp = () =>
    Array.from(crypto.randomBytes(5))
      .map((b) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32])
      .join("");
  const body = `${grp()}-${grp()}-${grp()}-${grp()}`;
  return prefix ? `${prefix}-${body}` : body;
}

export const TIER_DAYS = { day: 1, week: 7, month: 30, lifetime: null };
