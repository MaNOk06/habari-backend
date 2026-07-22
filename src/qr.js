// ---------------------------------------------------------------------------
// qr.js — signed QR tokens (spec section 7).  token = base64(payload).signature
// The signature is an HMAC with a server-only secret, so a ticket can't be
// forged, and a scanner can verify it without a database lookup.
// ---------------------------------------------------------------------------
import { createHmac } from "node:crypto";
const SECRET = process.env.QR_SECRET || "dev-qr-secret-change-me";
const sign = (data) => createHmac("sha256", SECRET).update(data).digest("base64url");

export function signTicket({ ticketId, eventId }) {
  const payload = Buffer.from(JSON.stringify({ t: ticketId, e: eventId })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}
export function verifyTicket(token) {
  if (typeof token !== "string" || !token.includes(".")) return { valid: false };
  const [payload, sig] = token.split(".");
  if (sign(payload) !== sig) return { valid: false };
  try {
    const { t, e } = JSON.parse(Buffer.from(payload, "base64url").toString());
    return { valid: true, ticketId: t, eventId: e };
  } catch { return { valid: false }; }
}
