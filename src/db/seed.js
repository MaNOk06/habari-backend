// Fills the database with demo accounts and events. Auto-runs on first start.
import bcrypt from "bcryptjs";
import { run, get, uid, now } from "./index.js";
import { createHash } from "node:crypto";

export async function isEmpty() {
  return (await get("SELECT COUNT(*) AS n FROM users")).n === 0;
}

export async function seed() {
  for (const t of ["users", "organizers", "events", "ticket_types", "orders", "tickets", "settlements", "gate_assignments", "audit_logs"])
    await run(`DELETE FROM ${t}`);

  const hash = (pw) => bcrypt.hashSync(pw, 10);
  const mkUser = async (name, email, phone, pw, role) => {
    const id = uid();
    await run("INSERT INTO users (id,name,email,phone,password_hash,role,created_at) VALUES (?,?,?,?,?,?,?)", id, name, email, phone, hash(pw), role, now());
    return id;
  };

  const adminId = await mkUser("Platform Admin", "admin@habari.gh", "0200000000", "admin123", "admin");
  const orgUserId = await mkUser("Kojo Nights", "organizer@habari.gh", "0244111222", "organizer123", "organizer");
  const orgUser2Id = await mkUser("Amma Afropole", "pending@habari.gh", "0244333444", "organizer123", "organizer");
  const gateId = await mkUser("Gate Staff One", "gate@habari.gh", "0244555666", "gate123", "gate_staff");

  const org1 = uid();
  await run("INSERT INTO organizers (id,user_id,org_name,contact,status,bank_name,account_number,recipient_code,created_at) VALUES (?,?,?,?,?,?,?,?,?)",
    org1, orgUserId, "Nights Collective", "kojo@nights.gh", "Approved", "GCB Bank", "1441000200300", "RCP_demo9x2k", now());
  const org2 = uid();
  await run("INSERT INTO organizers (id,user_id,org_name,contact,status,created_at) VALUES (?,?,?,?,?,?)",
    org2, orgUser2Id, "Afropole Curators", "amma@afropole.gh", "Pending", now());

  const mkEvent = async (orgId, title, category, date, venue, status, tickets) => {
    const id = uid();
    await run("INSERT INTO events (id,organizer_id,title,category,description,venue,city,date,start_time,end_time,status,event_qr_token,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
      id, orgId, title, category, title + " — a Habari event.", venue, "Accra", date, "8:00 PM", "2:00 AM", status,
      createHash("sha256").update(uid()).digest("hex").slice(0, 24), now());
    for (const t of tickets)
      await run("INSERT INTO ticket_types (id,event_id,name,price,quantity,sold,description) VALUES (?,?,?,?,?,?,?)",
        uid(), id, t.n, t.p, t.q, t.s || 0, "");
    return id;
  };

  const detty = await mkEvent(org1, "Detty December", "Nightlife", "2026-12-27", "Coco Beach", "Published",
    [{ n: "General", p: 120, q: 800, s: 512 }, { n: "VIP", p: 350, q: 200, s: 173 }]);
  await mkEvent(org1, "Alté Wave Live", "Concert", "2026-07-31", "Bloombar", "Published",
    [{ n: "Standing", p: 100, q: 200, s: 88 }]);
  await mkEvent(org1, "PyCon Ghana", "Tech", "2026-08-20", "Accra Digital Centre", "Published",
    [{ n: "Student", p: 80, q: 300, s: 244 }, { n: "Regular", p: 200, q: 500, s: 310 }]);
  await mkEvent(org1, "The Girls' Brunch", "Community", "2026-08-29", "Kempinski Gold Coast", "Published",
    [{ n: "Single", p: 150, q: 250, s: 198 }, { n: "Duo", p: 270, q: 80, s: 61 }]);
  await mkEvent(org1, "Chalé Wote Street Art", "Arts", "2026-08-22", "High Street, Jamestown", "Published",
    [{ n: "Day Pass", p: 50, q: 2000, s: 940 }]);
  await mkEvent(org1, "Startup Grind Accra", "Business", "2026-08-12", "Impact Hub Accra", "Published",
    [{ n: "Standard", p: 80, q: 120, s: 74 }]);
  await mkEvent(org1, "New Year Countdown", "Nightlife", "2026-12-31", "Front/Back", "Pending Approval",
    [{ n: "Early Bird", p: 90, q: 300, s: 0 }, { n: "Regular", p: 150, q: 500, s: 0 }]);

  await run("INSERT INTO settlements (id,event_id,organizer_id,gross,fees,payout,status,created_at) VALUES (?,?,?,?,?,?,?,?)",
    uid(), detty, org1, 96040, 1824, 94216, "Processing", now());
}

if (process.argv[1] && process.argv[1].endsWith("seed.js")) {
  await seed();
  console.log("Database seeded with demo users and events.");
}
