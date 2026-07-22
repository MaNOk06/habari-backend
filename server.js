// ---------------------------------------------------------------------------
// server.js — starts the Habari API.
//
// LOCAL mode: creates habari.db automatically and seeds demo data.
// CLOUD mode: set TURSO_DATABASE_URL + TURSO_AUTH_TOKEN and the same server
// uses your permanent Turso database instead (see DEPLOYMENT.md).
// ---------------------------------------------------------------------------
import express from "express";
import cors from "cors";
import { CLOUD } from "./src/db/index.js";
import { isEmpty, seed } from "./src/db/seed.js";

import authRoutes from "./src/routes/auth.js";
import eventRoutes from "./src/routes/events.js";
import orderRoutes from "./src/routes/orders.js";
import checkinRoutes from "./src/routes/checkin.js";
import organizerRoutes from "./src/routes/organizer.js";
import adminRoutes from "./src/routes/admin.js";

if (await isEmpty()) {
  await seed();
  console.log("First run: database seeded with demo data.");
}

const app = express();
app.use(cors());
app.use(express.json({ limit: "2mb" }));

app.get("/api/v1/health", (req, res) => res.json({ ok: true, service: "habari-api", mode: CLOUD ? "cloud" : "local", time: new Date().toISOString() }));
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/events", eventRoutes);
app.use("/api/v1/orders", orderRoutes);
app.use("/api/v1/checkin", checkinRoutes);
app.use("/api/v1/organizer", organizerRoutes);
app.use("/api/v1/admin", adminRoutes);

app.use((req, res) => res.status(404).json({ error: "route not found", path: req.path }));
// Safety net: any unexpected error becomes a clean JSON response.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "something went wrong" });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`\nHabari API running → http://localhost:${PORT} (${CLOUD ? "CLOUD/Turso" : "LOCAL"} database)`);
  console.log(`Health check       → http://localhost:${PORT}/api/v1/health\n`);
});
