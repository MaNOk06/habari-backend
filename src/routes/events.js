import { Router } from "express";
import { get, all, run, uid, now, eventWithTickets } from "../db/index.js";
import { requireAuth, requireRole, audit } from "../auth.js";
import { createHash } from "node:crypto";

const r = Router();
const myOrg = (userId) => get("SELECT * FROM organizers WHERE user_id = ?", userId);

r.get("/", async (req, res) => {
  const list = await all("SELECT * FROM events WHERE status IN ('Published','Ongoing') ORDER BY date");
  res.json({ events: await Promise.all(list.map(eventWithTickets)) });
});

r.get("/:id", async (req, res) => {
  const ev = await get("SELECT * FROM events WHERE id = ?", req.params.id);
  if (!ev) return res.status(404).json({ error: "event not found" });
  res.json({ event: await eventWithTickets(ev) });
});

r.get("/qr/:token", async (req, res) => {
  const ev = await get("SELECT * FROM events WHERE event_qr_token = ?", req.params.token);
  if (!ev) return res.status(404).json({ error: "event not found" });
  res.json({ event: await eventWithTickets(ev) });
});

r.get("/mine/list", requireAuth, requireRole("organizer"), async (req, res) => {
  const org = await myOrg(req.user.id);
  const list = await all("SELECT * FROM events WHERE organizer_id = ? ORDER BY created_at DESC", org?.id || "");
  res.json({ events: await Promise.all(list.map(eventWithTickets)) });
});

r.post("/", requireAuth, requireRole("organizer"), async (req, res) => {
  const org = await myOrg(req.user.id);
  if (org.status !== "Approved") return res.status(403).json({ error: "Your organizer account is awaiting approval" });
  const { title, category, description, venue, city, date, startTime, endTime, banner, tickets = [] } = req.body || {};
  if (!title || !date || !venue) return res.status(400).json({ error: "title, date, venue required" });

  const id = uid();
  await run("INSERT INTO events (id,organizer_id,title,category,description,venue,city,date,start_time,end_time,banner,status,event_qr_token,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    id, org.id, title, category || "Nightlife", description || "", venue, city || "Accra", date, startTime || "", endTime || "", banner || null,
    "Pending Approval", createHash("sha256").update(uid()).digest("hex").slice(0, 24), now());
  for (const t of tickets)
    await run("INSERT INTO ticket_types (id,event_id,name,price,quantity,sold,description) VALUES (?,?,?,?,?,?,?)",
      uid(), id, t.name, Number(t.price) || 0, Number(t.quantity) || 0, 0, t.description || "");

  await audit(req.user.id, "event.create", { eventId: id });
  res.status(201).json({ event: await eventWithTickets(await get("SELECT * FROM events WHERE id = ?", id)) });
});

r.patch("/:id", requireAuth, requireRole("organizer"), async (req, res) => {
  const org = await myOrg(req.user.id);
  const ev = await get("SELECT * FROM events WHERE id = ?", req.params.id);
  if (!ev) return res.status(404).json({ error: "event not found" });
  if (ev.organizer_id !== org?.id) return res.status(403).json({ error: "not your event" });

  const map = { title: "title", category: "category", description: "description", venue: "venue", city: "city", date: "date", startTime: "start_time", endTime: "end_time", banner: "banner", status: "status" };
  for (const [k, col] of Object.entries(map))
    if (req.body[k] !== undefined) await run(`UPDATE events SET ${col} = ? WHERE id = ?`, req.body[k], ev.id);

  await audit(req.user.id, "event.update", { eventId: ev.id });
  res.json({ event: await eventWithTickets(await get("SELECT * FROM events WHERE id = ?", ev.id)) });
});

export default r;
