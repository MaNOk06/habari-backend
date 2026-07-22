import { Router } from "express";
import { get, all, run, now } from "../db/index.js";
import { requireAuth, requireRole, audit } from "../auth.js";
import { verifyTicket } from "../qr.js";

const r = Router();
const assignedIds = async (userId) =>
  (await all("SELECT event_id FROM gate_assignments WHERE gate_staff_user_id = ?", userId)).map((a) => a.event_id);

r.get("/my-events", requireAuth, requireRole("gate_staff"), async (req, res) => {
  const ids = await assignedIds(req.user.id);
  if (ids.length === 0) return res.json({ events: [] });
  const placeholders = ids.map(() => "?").join(",");
  const events = await all(`SELECT id,title,date,venue FROM events WHERE id IN (${placeholders})`, ...ids);
  res.json({ events });
});

// Validate a scanned QR — full check list from spec section 8.
r.post("/", requireAuth, requireRole("gate_staff"), async (req, res) => {
  const { qrToken } = req.body || {};
  const allowed = await assignedIds(req.user.id);

  const v = verifyTicket(qrToken);
  if (!v.valid) return res.json({ result: "invalid", reason: "Signature invalid — not a genuine ticket" });

  const ticket = await get("SELECT * FROM tickets WHERE id = ?", v.ticketId);
  if (!ticket) return res.json({ result: "invalid", reason: "Ticket not found" });
  if (ticket.event_id !== v.eventId) return res.json({ result: "invalid", reason: "Ticket / event mismatch" });
  if (!allowed.includes(ticket.event_id)) return res.status(403).json({ result: "denied", reason: "You are not assigned to this event" });
  if (ticket.checked_in) return res.json({ result: "used", reason: `Already checked in at ${new Date(ticket.checked_in_at).toLocaleTimeString()}` });

  await run("UPDATE tickets SET checked_in = 1, checked_in_at = ?, scanned_by = ? WHERE id = ?", now(), req.user.id, ticket.id);
  await audit(req.user.id, "ticket.checkin", { ticketId: ticket.id, eventId: ticket.event_id });

  const tt = await get("SELECT name FROM ticket_types WHERE id = ?", ticket.ticket_type_id);
  res.json({ result: "valid", ticketType: tt?.name || "Ticket" });
});

r.get("/stats/:eventId", requireAuth, requireRole("gate_staff"), async (req, res) => {
  if (!(await assignedIds(req.user.id)).includes(req.params.eventId))
    return res.status(403).json({ error: "not assigned to this event" });
  const row = await get("SELECT COUNT(*) AS total, SUM(checked_in) AS checkedIn FROM tickets WHERE event_id = ?", req.params.eventId);
  res.json({ total: row.total || 0, checkedIn: row.checkedIn || 0 });
});

export default r;
