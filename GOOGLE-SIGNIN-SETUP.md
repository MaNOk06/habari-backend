# Adding "Sign in with Google" (for organizers)

The code is already built. This guide is the part only you can do: getting a
**Client ID** from Google and pasting it into two places. ~10 minutes.

## How it behaves (so you know what you're setting up)
- The Google button appears on the **organizer sign-in page** (`/login`).
- Existing account (any role) with that Google email → logs in as their role.
- Brand-new email → creates an **organizer account in "Pending"** status
  (you approve it from the admin console before they can publish events).
- Attendees are unaffected — they still buy with no account.
- If you skip this setup, the button simply doesn't show; everything else works.

---

## Part 1 — Get a Client ID from Google (one time)

Google's console UI is now the "Google Auth Platform." Labels shift, but you
need exactly one thing at the end: a **Web Client ID** ending in
`.apps.googleusercontent.com`.

1. Go to **https://console.cloud.google.com** and sign in with your Google
   account. Accept terms if asked.
2. Top-left project selector → **New Project** → name it `habari` → Create.
   Make sure that project is selected afterward.
3. In the search bar type **"Google Auth Platform"** (or "OAuth consent") and
   open it. Click **Get started** and fill the wizard:
   - App name: `Habari`   ·   User support email: your email.
   - **Audience: choose _External_.** (This matters — Internal won't work for a
     normal app, and the wizard won't let you change it later.)
   - Developer contact: your email. Finish/Save.
4. Now create the credential. Search **"Credentials"** → **Create Credentials**
   → **OAuth client ID**.
   - Application type: **Web application**.
   - Name: `habari-web` (just a label).
   - Under **Authorized JavaScript origins**, click **Add URI** and add your
     dev address exactly:
     ```
     http://localhost:5173
     ```
     (Add your live site URL here too later, e.g. `https://yoursite.com` — no
     trailing slash. When you deploy, add the Render/Vercel URL the same way.)
   - You can leave **Authorized redirect URIs** empty — this modern button flow
     doesn't use them.
   - Click **Create**.
5. A dialog shows your **Client ID** (ends in `.apps.googleusercontent.com`).
   Copy it. (There's also a client secret — you do **not** need it for this.)

> While testing, if Google says the app is "unverified" or blocks you, open the
> consent screen's **Audience / Test users** section and add your own Google
> email as a test user. Full public verification is only needed much later.

---

## Part 2 — Paste the Client ID into your project (two files)

**The same Client ID goes in both the backend and the frontend.**

**Backend** — in `habari-backend/.env`, fill the line:
```
GOOGLE_CLIENT_ID=1234567890-abcdef.apps.googleusercontent.com
```

**Frontend** — create a file `habari-frontend/.env` (same trick as before — use
VS Code so it doesn't become `.env.txt`) containing:
```
VITE_API_BASE=http://localhost:4000/api/v1
VITE_GOOGLE_CLIENT_ID=1234567890-abcdef.apps.googleusercontent.com
```
(The `VITE_` prefix is required — Vite only exposes variables that start with it.)

The frontend needs the ID to *show* Google's button; the backend needs the same
ID to *verify* that a sign-in was really issued for your app.

---

## Part 3 — Run and test

Two terminals as always:
```
habari-backend   → npm run start:cloud   (or npm start for local)
habari-frontend  → npm run dev
```
Go to `http://localhost:5173/login`. Below the password form you'll now see
**"Continue with Google."** Click it, pick your Google account:
- If your Google email matches a demo/existing account → you're logged in as
  that role.
- If it's a new email → a Pending organizer is created, you see the "pending
  approval" note, and land on the organizer dashboard. Approve it later by
  signing in as admin → Admin overview → Organizers → Approve.

---

## Troubleshooting

| Message | Meaning | Fix |
|---|---|---|
| Button doesn't appear | `VITE_GOOGLE_CLIENT_ID` not set (or frontend not restarted) | Add it to `habari-frontend/.env`, restart `npm run dev` |
| `Google sign-in isn't configured on the server` | `GOOGLE_CLIENT_ID` missing in backend `.env` | Add it, restart the backend |
| `origin_mismatch` / popup closes instantly | Your address isn't in Authorized JavaScript origins | Add `http://localhost:5173` exactly (no trailing slash), wait a few minutes |
| `Google sign-in could not be verified` | Frontend and backend Client IDs don't match | Make sure the **same** ID is in both `.env` files |
| Google "access blocked / unverified app" | App still in testing | Add your email as a Test user on the consent screen |

## When you deploy (later)
- Add your live frontend URL to **Authorized JavaScript origins** in the Google
  console (alongside the localhost one).
- Put `GOOGLE_CLIENT_ID` in Render's environment variables (backend) and
  `VITE_GOOGLE_CLIENT_ID` wherever the frontend is hosted.

## Files involved (nothing to edit — for reference)
- `src/routes/auth.js` → the `POST /auth/google` endpoint (verify + upsert)
- `src/components/GoogleButton.jsx` → renders Google's button
- `src/pages/Login.jsx` + `src/lib/auth.jsx` → wire the button to the backend
