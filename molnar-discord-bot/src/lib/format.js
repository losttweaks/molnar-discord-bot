import { AttachmentBuilder } from "discord.js";

export const maskKey = (k) =>
  !k ? "—" : k.length <= 10 ? k : `${k.slice(0, 7)}••••-••••-${k.slice(-4)}`;

export const fmtRelative = (iso) => {
  if (!iso) return "—";
  const s = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60); if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60); if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
};

export function rowsToCsv(rows) {
  if (!rows?.length) return "";
  const headers = Object.keys(rows[0]);
  const esc = (v) => {
    if (v === null || v === undefined) return "";
    const s = typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join("\n");
}

export function csvAttachment(rows, name = "export.csv") {
  return new AttachmentBuilder(Buffer.from(rowsToCsv(rows), "utf8"), { name });
}
