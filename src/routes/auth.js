import { Router } from "express";
import { get, run, uid, now } from "../db/index.js";
import { hashPassword, checkPassword, signToken, requireAuth, audit, publicUser } from "../auth.js";

const r = Router();
const SELF_SIGNUP_ROLES = ["attendee", "organizer", "gate_staff"];

r.post("/register", async (req, res) => {
  const { name, email, password, role = "attendee", phone, orgName } = req.body || {};
  if (!name || !email || !password) return res.status(400).json({ error: "name, email, password required" });
  if (!SELF_SIGNUP_ROLES.includes(role)) return res.status(400).json({ error: "invalid role" });
  if (await get("SELECT id FROM users WHERE email = ?", email.toLowerCase()))
    return res.status(409).json({ error: "email already registered" });

  const id = uid();
  await run("INSERT INTO users (id,name,email,phone,password_hash,role,created_at) VALUES (?,?,?,?,?,?,?)",
    id, name, email.toLowerCase(), phone || "", hashPassword(password), role, now());
  if (role === "organizer")
    await run("INSERT INTO organizers (id,user_id,org_name,contact,status,created_at) VALUES (?,?,?,?,?,?)",
      uid(), id, orgName || name, email.toLowerCase(), "Pending", now());

  const user = await get("SELECT * FROM users WHERE id = ?", id);
  await audit(id, "user.register", { role });
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

r.post("/login", async (req, res) => {
  const { email, password } = req.body || {};
  const user = await get("SELECT * FROM users WHERE email = ?", (email || "").toLowerCase());
  if (!user || !checkPassword(password || "", user.password_hash))
    return res.status(401).json({ error: "wrong email or password" });
  await audit(user.id, "user.login", {});
  res.json({ token: signToken(user), user: publicUser(user) });
});

r.get("/me", requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

// ── Sign in with Google (organizers) ──────────────────────────────────────
// The frontend sends the Google ID token ("credential"). We verify it with
// Google, then: existing email -> log that user in as their real role;
// brand-new email -> create a Pending organizer account and log them in.
import { OAuth2Client } from "google-auth-library";
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const googleClient = GOOGLE_CLIENT_ID ? new OAuth2Client(GOOGLE_CLIENT_ID) : null;

r.post("/google", async (req, res) => {
  if (!googleClient) return res.status(503).json({ error: "Google sign-in isn't configured on the server (GOOGLE_CLIENT_ID missing)" });
  const { credential } = req.body || {};
  if (!credential) return res.status(400).json({ error: "missing Google credential" });

  // 1. Verify the token really came from Google and was issued for OUR app.
  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: GOOGLE_CLIENT_ID });
    payload = ticket.getPayload();
  } catch {
    return res.status(401).json({ error: "Google sign-in could not be verified" });
  }
  const email = (payload.email || "").toLowerCase();
  const name = payload.name || email.split("@")[0];
  if (!email || !payload.email_verified) return res.status(401).json({ error: "Google account email not verified" });

  // 2. Existing user -> log in as their real role.
  let user = await get("SELECT * FROM users WHERE email = ?", email);
  let isNew = false;

  // 3. New user -> create a Pending organizer (password is a random unusable hash).
  if (!user) {
    const id = uid();
    await run("INSERT INTO users (id,name,email,phone,password_hash,role,created_at) VALUES (?,?,?,?,?,?,?)",
      id, name, email, "", hashPassword(uid() + uid()), "organizer", now());
    await run("INSERT INTO organizers (id,user_id,org_name,contact,status,created_at) VALUES (?,?,?,?,?,?)",
      uid(), id, name, email, "Pending", now());
    user = await get("SELECT * FROM users WHERE id = ?", id);
    isNew = true;
    await audit(id, "user.google_signup", { email });
  }

  await audit(user.id, "user.google_login", { email });
  res.json({ token: signToken(user), user: publicUser(user), isNew });
});

export default r;
