import { Router } from "express";
import { get, all, run, uid, now } from "../db/index.js";
import { requireAuth, requireRole, audit } from "../auth.js";

const r = Router();
r.use(requireAuth, requireRole("organizer"));

const myOrg = (userId) => get("SELECT * FROM organizers WHERE user_id = ?", userId);
const ownsEvent = async (org, eventId) => {
  const ev = await get("SELECT * FROM events WHERE id = ?", eventId);
  return ev && ev.organizer_id === org?.id ? ev : null;
};

r.post("/events/:eventId/gate-staff", async (req, res) => {
  const org = await myOrg(req.user.id);
  if (!(await ownsEvent(org, req.params.eventId))) return res.status(403).json({ error: "not your event" });
  const staff = await get("SELECT * FROM users WHERE email = ? AND role = 'gate_staff'", (req.body?.email || "").toLowerCase());
  if (!staff) return res.status(404).json({ error: "no gate-staff account with that email" });

  const existing = await get("SELECT id FROM gate_assignments WHERE event_id = ? AND gate_staff_user_id = ?", req.params.eventId, staff.id);
  if (!existing)
    await run("INSERT INTO gate_assignments (id,event_id,gate_staff_user_id,organizer_id,created_at) VALUES (?,?,?,?,?)",
      uid(), req.params.eventId, staff.id, org.id, now());

  await audit(req.user.id, "gatestaff.assign", { eventId: req.params.eventId, staffId: staff.id });
  res.status(201).json({ assigned: { event: req.params.eventId, staff: staff.email } });
});

r.get("/events/:eventId/attendees", async (req, res) => {
  const org = await myOrg(req.user.id);
  if (!(await ownsEvent(org, req.params.eventId))) return res.status(403).json({ error: "not your event" });
  res.json({ attendees: await attendeeRows(req.params.eventId) });
});

r.get("/events/:eventId/attendees.csv", async (req, res) => {
  const org = await myOrg(req.user.id);
  if (!(await ownsEvent(org, req.params.eventId))) return res.status(403).json({ error: "not your event" });
  const head = "Reference,Name,Email,Amount,Status";
  const body = (await attendeeRows(req.params.eventId))
    .map((a) => [a.reference, a.name, a.email, a.amount, a.status].join(",")).join("\n");
  res.header("Content-Type", "text/csv");
  res.header("Content-Disposition", "attachment; filename=attendees.csv");
  res.send(head + "\n" + body);
});

r.post("/bank", async (req, res) => {
  const org = await myOrg(req.user.id);
  const { bankName, accountNumber } = req.body || {};
  if (!bankName || !accountNumber) return res.status(400).json({ error: "bankName and accountNumber required" });
  // ── REAL PAYSTACK: POST /transferrecipient -> store the returned recipient_code ──
  const recipientCode = "RCP_" + uid().slice(0, 10);
  await run("UPDATE organizers SET bank_name = ?, account_number = ?, recipient_code = ? WHERE id = ?",
    bankName, accountNumber, recipientCode, org.id);
  await audit(req.user.id, "bank.connect", { recipientCode });
  res.json({ bank: { bankName, accountNumber, recipientCode } });
});

r.get("/settlements", async (req, res) => {
  const org = await myOrg(req.user.id);
  res.json({ settlements: await all("SELECT * FROM settlements WHERE organizer_id = ? ORDER BY created_at DESC", org?.id || "") });
});

async function attendeeRows(eventId) {
  return (await all("SELECT reference, buyer_name, buyer_email, amount, payment_status FROM orders WHERE event_id = ? ORDER BY created_at DESC", eventId))
    .map((o) => ({ reference: o.reference, name: o.buyer_name, email: o.buyer_email, amount: o.amount, status: o.payment_status }));
}

export default r;
