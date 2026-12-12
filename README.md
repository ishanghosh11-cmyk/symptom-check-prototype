# Symptom Check: clickable prototype

A patient describes symptoms on their iPhone, AI organizes the answers and drafts a possible assessment **for the doctor only**, and a licensed doctor reviews, edits and signs before anything reaches the patient.

> **Prototype only. Use the made-up test patients. Do not enter real health information.** Real patient data needs the compliance work in the design doc first (lawyer review, Business Associate Agreements, a HIPAA-eligible database, sign-in and audit logs).

## What's here

| Folder | What it is |
| --- | --- |
| `mobile/` | Patient app for iPhone (and later Android), built with Expo and Expo Router |
| `dashboard/` | Doctor dashboard and the shared API, built with Next.js |

The rules from the design doc are in `dashboard/src/lib/rules.ts` and `dashboard/src/lib/cases.ts`:

- **Emergency check first, no AI:** chest pain, trouble breathing, stroke signs and similar stop the visit with "Call 911"; thoughts of self-harm show 988.
- **Falls and orthopedic problems** are referred to in-person care immediately.
- **Neurological symptoms** jump to the top of the queue and need a video visit (or a referral) before any result can be sent.
- **Queue order:** neurological, then other red flags, then cases where the patient just answered the doctor's question (back to the top, not the back of the line), then wait time.
- **Texas only** at launch; doctors only see patients in states where they're licensed.
- **5 free visits, then $15** (no real payment in the prototype).
- **Prescribing is locked** until the patient's full medical and prescription history is on file.
- **Primary care report:** with the patient's consent, a report is due to their primary care doctor within 72 hours (Texas rule).
- **Daily limit:** 50 visits a day (change with `DAILY_CASE_LIMIT`); the built-in sample visits don't count; neurological cases are never turned away.
- Patients never see the AI draft; the patient API strips it.
- **Photos and videos:** patients can add up to 10 to a visit (when they start it, or later from the visit page), for things like a rash. Photos up to 15 MB, videos about a minute (50 MB). The doctor sees them on the case page.

## Who can see what

- **Patients** sign in on the phone with a private code (dashboard **Patient codes** page). The server only ever returns that patient's own visits, history and prescriptions. **New code** on that page signs every phone using the old code out.
- **Doctors:** every dashboard page and doctor action needs `DASHBOARD_PASSWORD` on the online host. 10 wrong passwords from one address block it for 15 minutes.
- **Activity** page: every doctor action, data reset, new code and patient sign-in (including failed ones).
- **Photos and videos** are saved on the server's disk next to the data (`DATA_DIR/uploads`), not in a public folder. A patient can only add to or open files on their own visits; the doctor's copy is behind the doctor password. The server checks each file really is a photo or video, whatever the phone says. Patients can take one back only until a doctor opens the visit.
- Limits on code guessing (10 tries per 15 minutes) and on AI use (30 question sets per patient per hour).

## Run it

You need [Node.js](https://nodejs.org) 20 or newer on your computer, and the free **Expo Go** app on your iPhone. Your phone and computer must be on the same Wi-Fi.

**1. Start the doctor dashboard** (Terminal window 1):

```bash
cd dashboard
npm install
npm run dev
```

Open http://localhost:3000. This is the doctor's view. "Reset test data" puts the sample cases back.

**2. Start the patient app** (Terminal window 2):

```bash
cd mobile
npm install
cp .env.example .env      # then put your computer's Wi-Fi address in .env
npx expo start --go
```

Scan the QR code with your iPhone camera; it opens in Expo Go.

**3. Try the flow:** open the dashboard's **Patient codes** page and sign in on the phone with a test patient's private code, start a visit, answer the questions, send it. Watch it appear in the dashboard queue, ask the patient a question, answer it on the phone, then sign and send a result.

### Use it on an iPad or a computer

- **Doctor dashboard:** on any iPad or computer on the same Wi-Fi, open `http://<your computer's Wi-Fi address>:3000` (the same address as in `mobile/.env`).
- **Patient app in a browser:** in the `mobile` folder run `npx expo start --web`, or press `w` in the window where `npx expo start` is running. It opens at http://localhost:8081. From an iPad, open `http://<your computer's Wi-Fi address>:8081`.
- **Patient app on iPad with Expo Go:** scan the same QR code. The app supports iPad and rotation.

### Turn on push notifications (one time)

Patients get a push notification whenever the doctor asks a question, orders labs, starts a video visit, sends a result, refers them out or replies to a follow-up, even with the app closed. This needs a free EAS project id:

```bash
cd mobile
npx eas-cli@latest login     # same Expo account as before
npx eas-cli@latest init      # adds the project id to app.json
npm start
```

Then sign in with a test patient's code and allow notifications. Without this step the app still shows alerts, but only while it is open.

### Use real AI (optional)

Without a key, the AI parts use a simple built-in mock so everything runs offline. To use Claude, put an Anthropic API key in `dashboard/.env.local`:

```bash
ANTHROPIC_API_KEY=sk-ant-...
```

Model: `claude-opus-5-5`, with structured outputs so drafts always have the same fields, and server-side fallback turned on so a declined request is retried on another model. Keep using made-up patients until the Business Associate Agreement is signed.

## Not built yet

- Real patient accounts (the prototype uses private codes per test patient), a separate sign-in for each doctor, a tamper-proof audit log (the prototype writes `audit.log` next to the data), encryption at rest (the prototype stores data in `dashboard/.data/db.json` and photos in `dashboard/.data/uploads`), removing location details from photos
- Real video calls, payments, e-prescribing, the primary care report itself
- Pediatric accounts (waiting on the pediatric ER doctor), specialist routing beyond a label
