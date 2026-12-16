# Manual Test Script — AI Petition History Tracker (Phase 1 MVP)

This manual click-by-click checklist verifies **AI-01..03**, **AIR-01..08**, privacy boundaries, fallback behavior, and mobile responsiveness in a running local stack.

---

## Prerequisites

1. Start **AI Microservice** (`ai-service/`):
   * Ensure `AI_SERVICE_SHARED_SECRET` matches `backend/.env` (`AI_SERVICE_SHARED_SECRET`).
   * Ensure `SUMMARIZER_MODE=baseline`.
   * Run: `uvicorn main:app --host 0.0.0.0 --port 8000`
2. Start **Express Backend** (`backend/`): `npm run dev` (Port `4000`).
3. Start **React Frontend** (`frontend/`): `npm run dev` (Port `5173`).

---

## Test Case 1 — Happy Path (Owning Lawyer with Earlier Entries)
1. Log in as an **approved Advocate** who owns a case with at least 2 earlier diary entries (including at least 1 `private` entry and 1 `shared` entry with a next date or court order).
2. Navigate to **Cases** $\rightarrow$ click that case $\rightarrow$ click the **Entries (Diary)** tab.
3. Click **Add Diary Entry**.
4. **Verify:**
   * The modal opens immediately without blocking the form fields.
   * A loading bar appears briefly (`Summarizing earlier case entries...`).
   * Within 5 seconds, a highlighted blue summary box appears above the form showing **2 to 3 plain-English sentences** describing the last court activity and next date/step (without making up numbers or dates).
   * The box displays **both labels**: `"AI generated, please verify"` and `"Informational, not legal advice"`.
   * Three action buttons appear: **Edit**, **Copy into entry**, **Ignore**.

## Test Case 2 — Edit, Copy & Non-Persistence Check
1. Inside the open summary box from Test Case 1, click **Edit**.
2. Modify one word in the editable text area and click **Save edit**.
   * **Verify in Backend Console / Network Tab:** `POST /api/v1/cases/:id/ai-summary/feedback` sends `{ "action": "edited", "method": "baseline", "model": "legalhub-baseline-v1", "latencyMs": ... }` with **zero** case text or summary text.
3. Click **Copy into entry**.
   * **Verify:** The summary text copies into the **Content / Notes** textarea below, and the AI box closes.
4. Click **Cancel** (do NOT click Record Entry) and refresh the page (`F5`).
   * **Verify:** No new diary entry was saved in the list (**AIR-06**).

## Test Case 3 — Ignore Action
1. Click **Add Diary Entry** again.
2. Wait for the AI summary box to appear, then click **Ignore**.
   * **Verify:** The AI box closes cleanly, the **Content / Notes** textarea stays empty, and `POST .../ai-summary/feedback` logs `"action": "ignored"`.

## Test Case 4 — Case with Zero or Very Short Entries (`"no summary"`)
1. Open a brand-new case with **0 diary entries** (or only a 1-word entry `"Ok."`).
2. Click **Add Diary Entry** (or **Add First Entry**).
3. **Verify:**
   * A calm message shows: `"No summary available (this case has insufficient earlier diary entries)."`
   * Backend Network log shows `hasSummary: false, summary: "no summary"` and `ai-service` terminal received **0 requests**.

## Test Case 5 — AI Microservice Stopped / Timeout Resilience (`AIR-05`)
1. Stop the Python `ai-service` terminal (`Ctrl + C`).
2. Open the case with earlier entries and click **Add Diary Entry**.
3. **Verify:**
   * No browser crash or white screen.
   * Non-blocking notice shows: `"AI summary is unavailable right now. Continue entering your diary entry manually."`
   * Fill Title, Body, Date and click **Record Entry** $\rightarrow$ entry saves normally!

## Test Case 6 — Privacy & Role Isolation (`AIR-01`, `AUTH-04`)
1. Log out and log in as the **Linked Client** of that same case.
2. Open the case $\rightarrow$ **Entries (Diary)** and **Timeline** tabs.
   * **Verify:** Client sees only `shared` entries, sees NO **Add Diary Entry** button, and sees NO AI summary box anywhere.
3. In browser DevTools or Postman, send `POST /api/v1/cases/<CASE_ID>/ai-summary` using the **Client JWT**, **Admin JWT**, or **Another Lawyer's JWT**.
   * **Verify:** All three return `403 Forbidden`.
4. Send `POST http://localhost:8000/api/v1/ai/petition-summary` directly without `X-AI-Service-Secret`.
   * **Verify:** Returns `403 Forbidden`.

## Test Case 7 — Mobile Responsive Check (375px)
1. Open Chrome DevTools (`F12`) $\rightarrow$ Toggle Device Toolbar $\rightarrow$ select `iPhone SE (375px)`.
2. Open **Add Diary Entry** with an AI summary visible.
   * **Verify:** Title badge (`AI generated, please verify`), summary text, disclaimer (`Informational, not legal advice`), and stacked **Edit / Copy into entry / Ignore** buttons fit inside the viewport with zero horizontal overflow.
