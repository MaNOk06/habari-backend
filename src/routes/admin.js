import { Router } from "express";
import { get, all, run, now } from "../db/index.js";
import { requireAuth, requireRole, audit } from "../auth.js";

const r = Router();
r.use(requireAuth, requireRole("admin"));

r.get("/analytics", async (req, res) => {
  const count = async (sql, ...p) => (await get(sql, ...p)).n;
  const revenue = await get("SELECT COALESCE(SUM(amount),0) AS gross, COALESCE(SUM(fees),0) AS fees FROM orders WHERE payment_status = 'paid'");
  res.json({
    events: {
      total: await count("SELECT COUNT(*) AS n FROM events"),
      live: await count("SELECT COUNT(*) AS n FROM events WHERE status IN ('Published','Ongoing')"),
      pending: await count("SELECT COUNT(*) AS n FROM events WHERE status = 'Pending Approval'"),
    },
    organizers: {
      total: await count("SELECT COUNT(*) AS n FROM organizers"),
      approved: await count("SELECT COUNT(*) AS n FROM organizers WHERE status = 'Approved'"),
      pending: await count("SELECT COUNT(*) AS n FROM organizers WHERE status = 'Pending'"),
    },
    revenue: { processed: revenue.gross, fees: revenue.fees },
    ticketsSold: await count("SELECT COUNT(*) AS n FROM tickets"),
    users: await count("SELECT COUNT(*) AS n FROM users"),
  });
});

r.get("/organizers", async (req, res) => res.json({ organizers: await all("SELECT * FROM organizers ORDER BY created_at DESC") }));
r.patch("/organizers/:id", async (req, res) => {
  const { status } = req.body || {};
  if (!["Approved", "Suspended", "Pending"].includes(status)) return res.status(400).json({ error: "bad status" });
  const org = await get("SELECT * FROM organizers WHERE id = ?", req.params.id);
  if (!org) return res.status(404).json({ error: "organizer not found" });
  await run("UPDATE organizers SET status = ? WHERE id = ?", status, org.id);
  await audit(req.user.id, "organizer.status", { organizerId: org.id, status });
  res.json({ organizer: await get("SELECT * FROM organizers WHERE id = ?", org.id) });
});

r.get("/events/pending", async (req, res) => res.json({ events: await all("SELECT * FROM events WHERE status = 'Pending Approval' ORDER BY created_at DESC") }));
r.patch("/events/:id/status", async (req, res) => {
  const { status } = req.body || {};
  const allowed = ["Draft", "Pending Approval", "Published", "Ongoing", "Completed", "Archived"];
  if (!allowed.includes(status)) return res.status(400).json({ error: "bad status" });
  const ev = await get("SELECT * FROM events WHERE id = ?", req.params.id);
  if (!ev) return res.status(404).json({ error: "event not found" });
  await run("UPDATE events SET status = ? WHERE id = ?", status, ev.id);
  await audit(req.user.id, "event.status", { eventId: ev.id, status });
  res.json({ event: await get("SELECT * FROM events WHERE id = ?", ev.id) });
});

r.get("/settlements", async (req, res) => res.json({ settlements: await all("SELECT * FROM settlements ORDER BY created_at DESC") }));
r.patch("/settlements/:id/release", async (req, res) => {
  const s = await get("SELECT * FROM settlements WHERE id = ?", req.params.id);
  if (!s) return res.status(404).json({ error: "settlement not found" });
  // ── REAL PAYSTACK: POST /transfer using the organizer's recipient_code ──
  const transferRef = "TRF_" + Math.random().toString(36).slice(2, 12);
  await run("UPDATE settlements SET status = 'Processing', transfer_ref = ? WHERE id = ?", transferRef, s.id);
  await audit(req.user.id, "settlement.release", { settlementId: s.id, transferRef });
  res.json({ settlement: await get("SELECT * FROM settlements WHERE id = ?", s.id) });
});

r.get("/audit-logs", async (req, res) => res.json({ logs: await all("SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 200") }));
r.get("/users", async (req, res) => res.json({ users: await all("SELECT id,name,email,role,created_at FROM users ORDER BY created_at DESC") }));

export default r;
