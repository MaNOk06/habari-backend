# Habari — Backend API + Database

The engine room. This is a Node + Express API with a **real SQLite database**.
It's one of **two** projects — the other is `habari-frontend` (the website).
Keep them in **separate folders**.

---

## 0. The mental model (read once)

```
habari-frontend  →  the website        →  http://localhost:5173   (you LOOK at this)
habari-backend   →  the API + database →  http://localhost:4000   (data LIVES here)  ← you are here
```

Two programs, two folders, two terminals, running at the same time.

**Important:** `http://localhost:4000` on its own is NOT a website. Opening it in
a browser shows `{"error":"route not found"}` — that's correct. The API speaks
JSON at addresses that start with `/api/v1`. Try
`http://localhost:4000/api/v1/health` in your browser — you'll see a small JSON
"ok" message. That's how you know the API is alive.

---

## 1. Install Node.js (one time)

1. Download the **LTS** installer from https://nodejs.org and run it.
2. Check it in a fresh terminal: `node -v`
3. **You need Node 22.5 or newer** (you have v24 — perfect). This matters
   because the database is built into Node itself (see below).

---

## 2. Run the API

Open a terminal **inside this folder** (the one with `server.js`):

```
cd path/to/habari-backend
npm install
npm start
```

- `npm install` downloads Express and the login libraries (one time).
- `npm start` launches the API. The **first time**, it automatically creates the
  database file `habari.db` and fills it with demo data. You'll see:
  ```
  First run: database created and seeded with demo data.
  Habari API running → http://localhost:4000
  ```
- Leave this terminal open. Stop the server with **Ctrl + C**.
- Use `npm run dev` instead if you want it to auto-restart when you edit code.

---

## 3. The database — what it is and how to work with it

### Two modes, one codebase
The backend runs in one of two modes, decided by environment variables:

| Mode | When | Where data lives |
|---|---|---|
| **LOCAL** (default) | You run `npm start` with no setup | the `habari.db` file in this folder |
| **CLOUD** (permanent) | `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN` are set | your hosted Turso database, 24/7 |

Local mode is what you use while building on your laptop. Cloud mode is what a
permanent deployment (e.g. Render) uses — same code, same tables, but the data
lives in the cloud and survives restarts and redeploys. The startup log tells
you which mode you're in, and so does `/api/v1/health` (`"mode":"local"` or
`"cloud"`). Full deployment walkthrough: see `DEPLOYMENT.md`.

To try cloud mode from your own machine (Windows PowerShell):
```
$env:TURSO_DATABASE_URL="libsql://your-db.turso.io"
$env:TURSO_AUTH_TOKEN="your-token"
npm start
```

### What it is (local mode)
Your data lives in a single file called **`habari.db`**, created automatically
in this folder. That's a **real SQLite database** — the same engine that runs
inside phones, browsers, and countless apps. It replaces the old "JSON file"
approach with genuine SQL tables, columns, and queries.

You did **not** have to install a database server. SQLite is **built into Node**
(the `node:sqlite` module), so there's nothing extra to download and nothing to
compile. This is why you need Node 22.5+.

### How it gets created
1. `server.js` starts.
2. `src/db/index.js` opens `habari.db` (creating the file if missing).
3. It runs `src/db/schema.sql`, which creates every table `IF NOT EXISTS`.
4. If the database is empty, `src/db/seed.js` inserts the demo accounts + events.

So you never create the database by hand — **starting the server creates it.**
The table definitions you can read (and edit) live in **`src/db/schema.sql`**.
There are nine tables, one per the spec's data model: `users`, `organizers`,
`events`, `ticket_types`, `orders`, `tickets`, `settlements`,
`gate_assignments`, `audit_logs`.

### Starting over (fresh database)
```
npm run reset      # deletes habari.db
npm start          # recreates + re-seeds it
```
or reseed without deleting: `npm run seed`.

### Looking inside the database (optional but recommended)
The friendliest way to *see* your data:

1. Download **DB Browser for SQLite** (free): https://sqlitebrowser.org
2. Open it → **Open Database** → choose `habari.db` in this folder.
3. Click the **Browse Data** tab and pick a table (try `users` or `tickets`).
   You'll see the actual rows the API created.

> Tip: close DB Browser (or click "Write Changes") before starting the server,
> and stop the server before writing in DB Browser — two programs shouldn't
> hold the file open for writing at the same moment.

Prefer the command line? If you have the `sqlite3` tool installed:
```
sqlite3 habari.db "SELECT name, email, role FROM users;"
```

---

## 4. Demo accounts (created by the seed)

| Role | Email | Password | Can do |
|---|---|---|---|
| Admin | `admin@habari.gh` | `admin123` | analytics, approvals, settlements, audit log |
| Organizer (approved) | `organizer@habari.gh` | `organizer123` | create events, attendees, assign gate staff |
| Organizer (pending) | `pending@habari.gh` | `organizer123` | blocked until admin approves |
| Gate staff | `gate@habari.gh` | `gate123` | scan tickets for assigned events only |

Attendees don't need an account — they buy with just a name + email.

---

## 5. Trying the API by hand

Health check (open in a browser or terminal):
```
curl http://localhost:4000/api/v1/health
```

Log in and get a token:
```
curl -X POST http://localhost:4000/api/v1/auth/login ^
  -H "Content-Type: application/json" ^
  -d "{\"email\":\"admin@habari.gh\",\"password\":\"admin123\"}"
```
(On Windows Command Prompt the `^` continues a line. In PowerShell, put it all
on one line. Easiest of all: use a tool like **Postman** or the **Thunder
Client** VS Code extension.)

The response contains a `token`. For protected routes, send it as a header:
`Authorization: Bearer <token>`.

---

## 6. Full API reference (everything under `/api/v1`)

**Auth**
- `POST /auth/register` — create an account (attendee / organizer / gate_staff)
- `POST /auth/login` — get a token
- `GET  /auth/me` — who am I *(token)*

**Events**
- `GET  /events` — published events (public)
- `GET  /events/:id` — one event (public)
- `GET  /events/qr/:token` — resolve an event's QR (public)
- `GET  /events/mine/list` — my events *(organizer)*
- `POST /events` — create an event *(organizer, must be approved)*
- `PATCH /events/:id` — edit an event *(organizer)*

**Orders (no account needed)**
- `POST /orders` — start an order, returns a Paystack URL
- `POST /orders/verify` — confirm payment → issue signed QR tickets
- `GET  /orders/:reference` — look up an order + its tickets

**Check-in**
- `GET  /checkin/my-events` — events I can scan *(gate staff)*
- `POST /checkin` — validate a scanned QR *(gate staff)*
- `GET  /checkin/stats/:eventId` — live check-in count *(gate staff)*

**Organizer**
- `POST /organizer/events/:eventId/gate-staff` — assign a scanner by email
- `GET  /organizer/events/:eventId/attendees` — attendee list
- `GET  /organizer/events/:eventId/attendees.csv` — same as CSV download
- `POST /organizer/bank` — connect payout bank (mock recipient code)
- `GET  /organizer/settlements` — my payouts

**Admin**
- `GET  /admin/analytics` — platform totals
- `GET  /admin/organizers` · `PATCH /admin/organizers/:id` — approve / suspend
- `GET  /admin/events/pending` · `PATCH /admin/events/:id/status` — approve events
- `GET  /admin/settlements` · `PATCH /admin/settlements/:id/release` — pay out
- `GET  /admin/audit-logs` — sensitive-action trail
- `GET  /admin/users` — all users

---

## 7. Where the real Paystack goes

Everything works end-to-end now with **mock** payments so you can build without
keys. When you're ready for real money, the exact spots are marked in the code
with `── REAL PAYSTACK:` comments:

- `src/routes/orders.js` → `POST /orders`: call Paystack `transaction/initialize`
  and return the real `authorization_url`.
- `src/routes/orders.js` → `POST /orders/verify`: call `transaction/verify/:ref`
  and only issue tickets if Paystack says the payment succeeded.
- `src/routes/organizer.js` → `POST /bank`: call `transferrecipient` and store
  the real `recipient_code`.
- `src/routes/admin.js` → settlement release: call `transfer` with that code.

Put your secret key in an environment variable (never hard-code it):
`set PAYSTACK_SECRET=sk_test_xxx` before `npm start`.

---

## 8. Project map

```
habari-backend/
├─ server.js               starts the API, mounts all routes, seeds on first run
├─ package.json            libraries + the start/dev/seed/reset commands
├─ habari.db               ← YOUR DATABASE (created on first run; not in the zip)
└─ src/
   ├─ db/
   │  ├─ schema.sql        the 9 tables — read this to understand the data
   │  ├─ index.js          opens the database, gives run()/get()/all() helpers
   │  └─ seed.js           inserts the demo accounts + events
   ├─ auth.js              passwords, login tokens, RBAC, audit logging
   ├─ qr.js                signs + verifies ticket QR codes
   └─ routes/
      ├─ auth.js           register / login / me
      ├─ events.js         browse + organizer event management
      ├─ orders.js         no-account checkout + ticket issuing
      ├─ checkin.js        gate-staff QR validation
      ├─ organizer.js      gate staff, attendees, bank, settlements
      └─ admin.js          analytics, approvals, payouts, audit
```

---

## 9. Common problems & fixes

| What you see | Meaning | Fix |
|---|---|---|
| `EADDRINUSE :::4000` | Port 4000 already has a server on it | Stop the other one (Ctrl+C in its terminal) or run `npx kill-port 4000` |
| `{"error":"route not found"}` in browser | You opened `/` — normal | Use an address starting with `/api/v1`, e.g. `/api/v1/health` |
| `Cannot find module 'express'` | Didn't install | Run `npm install` **in this folder** |
| `No such built-in module: node:sqlite` | Node is too old | Update Node to 22.5+ (you're on 24, so this shouldn't happen) |
| Weird / duplicate demo data | Database in an odd state | `npm run reset` then `npm start` |
| Frontend can't reach the API | API not running, or wrong folder | Make sure `npm start` is running here, in `habari-backend`, on port 4000 |

**The #1 rule that prevents most problems:** the two projects stay in two
separate folders and run in two separate terminals. If you ever see backend
files (`server.js`, `src/routes`) sitting next to frontend files
(`index.html`, `vite.config.js`), they got merged — pull them back apart.

---

## 10. What's next

The API is complete and tested. The next step is connecting the **frontend** to
it: replace the frontend's sample data with `fetch` calls to
`http://localhost:4000/api/v1/...`, and turn the "View as" dropdown into a real
login using `POST /auth/login`. Best done together in Claude Code so we can test
each screen as we wire it.
