// Identity (who are you) + access control (are you allowed?)
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { get, run, uid, now } from "./db/index.js";

const SECRET = process.env.JWT_SECRET || "dev-secret-change-me";

export const hashPassword = (pw) => bcrypt.hashSync(pw, 10);
export const checkPassword = (pw, hash) => bcrypt.compareSync(pw, hash);
export const signToken = (user) =>
  jwt.sign({ sub: user.id, role: user.role, name: user.name }, SECRET, { expiresIn: "7d" });

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Sign in required" });
  try {
    const payload = jwt.verify(token, SECRET);
    const user = await get("SELECT * FROM users WHERE id = ?", payload.sub);
    if (!user) return res.status(401).json({ error: "Account not found" });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired session" });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role))
      return res.status(403).json({ error: "You don't have access to this" });
    next();
  };
}

export async function audit(userId, action, meta = {}) {
  await run("INSERT INTO audit_logs (id,user_id,action,meta,timestamp) VALUES (?,?,?,?,?)",
    uid(), userId, action, JSON.stringify(meta), now());
}

export const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role });
