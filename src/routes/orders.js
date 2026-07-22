import { Router } from "express";
import { get, all, run, uid, now } from "../db/index.js";
import { signTicket } from "../qr.js";

const r = Router();
const PLATFORM_FEE = 0.019;

// Attendees buy WITHOUT an account (spec 2.3).
r.post("/", async (req, res) => {
  const { eventId, items = [], buyer = {} } = req.body || {};
  const ev = await get("SELECT * FROM events WHERE id = ?", eventId);
  if (!ev) return res.status(404).json({ error: "event not found" });
  if (!buyer.name || !buyer.email) return res.status(400).json({ error: "buyer name and email required" });

  let amount = 0;
  const lines = [];
  for (const it of items) {
    const tt = await get("SELECT * FROM ticket_types WHERE id = ? AND event_id = ?", it.ticketTypeId, eventId);
    if (!tt) return res.status(400).json({ error: "bad ticket type" });
    if (tt.sold + it.qty > tt.quantity) return res.status(409).json({ error: `${tt.name} is sold out` });
    amount += tt.price * it.qty;
    lines.push({ ticketTypeId: tt.id, name: tt.name, qty: it.qty, price: tt.price });
  }

  const reference = "EGO-" + uid().slice(0, 8).toUpperCase();
  const fees = Math.round(amount * PLATFORM_FEE);
  await run("INSERT INTO orders (id,reference,event_id,buyer_name,buyer_email,buyer_phone,amount,fees,payout,payment_status,items,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
    uid(), reference, eventId, buyer.name, buyer.email, buyer.phone || "", amount, fees, amount - fees, "pending", JSON.stringify(lines), now());

  // ── REAL PAYSTACK: /transaction/initialize -> return real authorization_url ──
  res.status(201).json({
    order: { reference, amount, status: "pending" },
    paystack: { authorization_url: `https://checkout.paystack.com/mock/${reference}`, reference },
  });
});

// Verify payment -> mark paid -> issue signed QR tickets -> "email" them.
r.post("/verify", async (req, res) => {
  const { reference } = req.body || {};
  const order = await get("SELECT * FROM orders WHERE reference = ?", reference);
  if (!order) return res.status(404).json({ error: "order not found" });
  if (order.payment_status === "paid") return res.json({ order: await publicOrder(order) });

  // ── REAL PAYSTACK: GET /transaction/verify/:reference and confirm success ──
  await run("UPDATE orders SET payment_status = 'paid' WHERE id = ?", order.id);

  const lines = JSON.parse(order.items || "[]");
  for (const line of lines) {
    await run("UPDATE ticket_types SET sold = sold + ? WHERE id = ?", line.qty, line.ticketTypeId);
    for (let i = 0; i < line.qty; i++) {
      const id = uid();
      await run("INSERT INTO tickets (id,order_id,event_id,ticket_type_id,qr_token,checked_in,created_at) VALUES (?,?,?,?,?,0,?)",
        id, order.id, order.event_id, line.ticketTypeId, signTicket({ ticketId: id, eventId: order.event_id }), now());
    }
  }
  const count = (await get("SELECT COUNT(*) AS n FROM tickets WHERE order_id = ?", order.id)).n;
  console.log(`[email] Sent ${count} ticket(s) for ${order.reference} to ${order.buyer_email}`);
  res.json({ order: await publicOrder(await get("SELECT * FROM orders WHERE id = ?", order.id)) });
});

r.get("/:reference", async (req, res) => {
  const order = await get("SELECT * FROM orders WHERE reference = ?", req.params.reference);
  if (!order) return res.status(404).json({ error: "order not found" });
  res.json({ order: await publicOrder(order) });
});

async function publicOrder(order) {
  const tickets = await all("SELECT t.id, t.qr_token, t.checked_in, tt.name AS type_name FROM tickets t JOIN ticket_types tt ON tt.id = t.ticket_type_id WHERE t.order_id = ?", order.id);
  return {
    reference: order.reference, amount: order.amount, status: order.payment_status,
    buyer: { name: order.buyer_name, email: order.buyer_email, phone: order.buyer_phone },
    items: JSON.parse(order.items || "[]"),
    tickets: tickets.map((t) => ({ id: t.id, qrToken: t.qr_token, checkedIn: !!t.checked_in, type: t.type_name })),
  };
}

export default r;
