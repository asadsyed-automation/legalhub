# Viva & Beginner Learning Guide — AI Petition History Tracker (`F-15`)

> **Why this file exists:** You should be able to open any file in this feature and explain *what it does, why it is designed that way, and how we proved it works* during your FYP viva.

---

## 1. The Big Picture (Multan Kutchery Analogy)

Think of an advocate walking into court with an old *Basta* (case file):
1. When the advocate opens **"Add Diary Entry"**, the React frontend asks our **chamber *Munshi* (Express Backend)** for a quick brief.
2. The *Munshi* checks the advocate's bar card (**JWT + Case Ownership** — clients, admins, and rival lawyers are turned away with `403`).
3. The *Munshi* pulls **only that single client's earlier diary sheets** from the cabinet (**PostgreSQL `case_entries`**) and steps into a locked back room (**private FastAPI `ai-service`** protected by `X-AI-Service-Secret`).
4. The back-room assistant writes a **2–3 sentence rough slip** stating what the court did last and the next date—never making up fake dates or numbers, and stamping **"AI generated, please verify — Informational, not legal advice"**.
5. That rough slip is **never stapled into the permanent court register** (`case_entries`). The lawyer can **Edit**, **Copy into entry**, or **Ignore** it—and if the back room is busy or offline (>10s), the lawyer still writes today's entry normally.

---

## 2. File-by-File Inventory (Every File Touched or Created)

| Layer | File | Purpose in One Sentence |
| :--- | :--- | :--- |
| Config | `backend/src/config/env.js`, `backend/.env.example` | Reads `AI_SERVICE_URL`, `AI_SERVICE_SHARED_SECRET`, and `AI_REQUEST_TIMEOUT_MS` (`10000 ms`). |
| Backend Client | `backend/src/services/ai.service.js` | Sends private `fetch` requests to FastAPI with `X-AI-Service-Secret` and a hard 10-second `AbortController` timeout. |
| Validation | `backend/src/modules/case/caseEntry.schemas.js` | Validates `:id` UUID params and metadata-only feedback payload (`edited \| copied \| ignored`), stripping any text fields. |
| Business Logic | `backend/src/modules/case/aiSummary.service.js` | Enforces lawyer/assigned-associate ownership, loads only that case's entries, short-circuits empty/short cases, and logs metadata only. |
| Controller & Routes | `backend/src/modules/case/aiSummary.controller.js`, `case.routes.js` | Exposes `POST /cases/:id/ai-summary` (with per-user `express-rate-limit`) and `POST /cases/:id/ai-summary/feedback`. |
| Backend Tests | `backend/tests/petitionSummary.test.js`, `petitionSummary.unit.test.js` | Tests auth (`403`/`404`/`401`), isolation, `"no summary"`, timeout fallback, zero DB writes, telemetry privacy, and `429` rate limit. |
| AI Engine | `ai-service/summarizers.py` | Pluggable `BaselineSummarizer` (Pakistani order keywords, 2–3 sentences) and optional `HuggingFaceSummarizer` with digit hallucination check. |
| AI Server | `ai-service/main.py`, `ai-service/.env.example` | Protects endpoints with `X-AI-Service-Secret` (`hmac.compare_digest`), restricts CORS, and serves `POST /api/v1/ai/petition-summary`. |
| AI Tests | `ai-service/tests/test_ai_service.py` | `pytest` suite verifying 2–3 sentences, zero invented digits, short/empty handling, shared-secret lock, and HF pipeline/guard. |
| Evaluation Kit | `ai-service/eval/cases_template.json`, `run_eval.py`, `score_eval.py` | Synthetic 30-case schema (+2 sample cases), CSV generator (`ratings_sheet.csv`), and accuracy/hallucination scorer (`75%` target). |
| Frontend API | `frontend/src/api/ai.api.js` | Calls backend `/cases/:id/ai-summary` and `/ai-summary/feedback` via `apiClient` (never calls port `8000` directly). |
| Frontend UI | `frontend/src/components/CaseEntriesTab.jsx`, `CaseEntriesTab.css` | Renders highlighted AI box with loading state, two required labels, and Edit / Copy into entry / Ignore buttons. |
| Docs & QA | `backend/docs/API_CONTRACT.md`, `DB_DESIGN.md`, `docs/MANUAL_TEST_AI_TRACKER.md` | Updates runtime API contract, zero-persistence DB note, and click-by-click manual QA script. |

---

## 3. One Request Traced End-to-End (Browser $\rightarrow$ API $\rightarrow$ AI $\rightarrow$ UI)

1. **Browser (`CaseEntriesTab.jsx`):** Lawyer clicks **Add Diary Entry** $\rightarrow$ modal opens immediately (`aiLoading = true`) $\rightarrow$ `aiApi.getPetitionSummary(caseId)` sends `POST /api/v1/cases/:id/ai-summary` with `Authorization: Bearer <JWT>`.
2. **Express Middleware (`case.routes.js`):**
   * `verifyToken` decodes JWT and loads `req.user`.
   * `requireApprovedLawyer` checks role (`lawyer` or `law_firm`) and approved bar status.
   * `aiSummaryRateLimiter` checks user quota (`user:${req.user.id}`, max 20 / 15 min).
   * `validate` verifies `:id` is a valid UUID.
3. **Express Service (`aiSummary.service.js`):**
   * Checks `caseRecord.lawyerId === user.id || caseRecord.assignedLawyerId === user.id`.
   * Queries `CaseEntry.findAll({ where: { caseId } })` (includes `private` + `shared` entries of this case only).
   * Formats entries chronologically; if `< 30` chars or `< 5` words, returns `"no summary"` without calling AI.
4. **Express $\rightarrow$ FastAPI (`ai.service.js` $\rightarrow$ `ai-service/main.py`):**
   * Node sends `POST http://localhost:8000/api/v1/ai/petition-summary` with header `X-AI-Service-Secret` and a 10-second `AbortController` timer.
   * FastAPI checks the secret, runs `get_summarizer()` (`baseline` in deployment, optional `model` locally), extracts 2–3 factual sentences, and returns `{ summary, has_summary, method, model, latency_ms }`.
5. **Back to UI (`CaseEntriesTab.jsx`):**
   * Express logs metadata (`method`, `model`, `latencyMs`, `caseId`, `userId`)—never text—and returns JSON without writing to `case_entries`.
   * React displays the highlighted blue box above the form with `"AI generated, please verify"`, `"Informational, not legal advice"`, and **Edit / Copy into entry / Ignore**.

---

## 4. Model Size & Hosting Decision (Why `baseline` Runs Live on Render)

* **Render Free Tier Limit:** `512 MB` RAM and `0.1` CPU.
* **Hugging Face Stack Size:** CPU-only `torch` + `transformers` requires `~900 MB – 1.2 GB` disk and `~300–500 MB` RAM just on import.
* **Candidate Models:**
  * `Falconsai/text_summarization` (`t5-small`, ~60–77M params, ~242 MB weights) needs `~500 MB – 1 GB` RAM to load/run $\rightarrow$ exceeds `512 MB` total container RAM.
  * `facebook/bart-large-cnn` (~406–407M params, ~1.63 GB FP32 / ~971 MB FP16) needs `3–4 GB` RAM $\rightarrow$ impossible on `512 MB`.
* **Decision:** Deploy **`baseline`** (`legalhub-baseline-v1`, <50 MB RAM, <50 ms) as the live default, and keep **`model`** (`HF_MODEL_ID`) as an optional offline/local path in `summarizers.py` and `eval/run_eval.py`.

---

## 5. Deviation Log (SRS `AI-01..03`, `AIR-01..09`)

| SRS ID | SRS Expectation | What Was Implemented & Verified | Status / Deviation |
| :--- | :--- | :--- | :--- |
| **AI-01** | 2–3 sentence summary within 5s (10s hard cap), edit/ignore, `"AI generated, please verify"` | `10000 ms` backend timeout; `baseline` runs in `<50 ms`; UI supports Edit/Copy/Ignore + label | **Compliant** (Deployed `baseline` instead of live HF model due to 512 MB Render limit) |
| **AI-02** | Evaluate on 30 sample cases (10 civil, 10 family, 10 criminal) reviewed by a practicing lawyer, target $\ge 75\%$ (`23/30`) | Built `cases_template.json` (schema + 2 samples), `run_eval.py`, `score_eval.py` | **Tooling Ready** (Teammate & practicing lawyer still need to populate remaining 28 cases and rate CSV) |
| **AI-03** | `"informational, not legal advice"` label and `"Talk to a lawyer"` action on AI text | UI displays `"Informational, not legal advice"` inside the summary box | **Minor Scope Deviation:** `"Talk to a lawyer"` button omitted inside the *lawyer-only* diary modal because the reader *is* the lawyer (clients never see AI text) |
| **AIR-01** | Use only entries of the opened case, never other cases/clients | `CaseEntry.findAll({ where: { caseId } })` enforced server-side & tested in Jest | **Compliant** |
| **AIR-02** | Facts present in entries only, plain English, 0 invented facts target | `BaselineSummarizer` extracts verbatim sentences; `HuggingFaceSummarizer` checks all digit tokens against input (`verify_no_invented_digits`) | **Compliant** |
| **AIR-03** | Lawyer Y/N rating across 30 samples against 75% target | Implemented exact 3-question scoring (`Facts`, `Completeness`, `Clarity`) in `score_eval.py` | **Tooling Ready** |
| **AIR-04** | Compare tracker against baseline | `run_eval.py` & `score_eval.py` output side-by-side `baseline` vs `model` comparison rows | **Compliant** |
| **AIR-05** | Keep working when AI fails or is slow | Backend catches network/timeout errors (`available: false`); UI keeps form open with non-blocking message | **Compliant** |
| **AIR-06** | Never save summary as legal record unless lawyer copies & submits | Summary is ephemeral JSON; `CaseEntry.create` is never called by AI endpoint (tested in Jest) | **Compliant** |
| **AIR-07** | Record whether lawyer edited or ignored each summary | `POST /cases/:id/ai-summary/feedback` logs `{ action, method, model, latencyMs }` to structured JSON logs without text | **Partial / Hosting Note:** Logged to stdout structured JSON rather than a new DB table to avoid storing AI telemetry in Postgres |
| **AIR-08** | Never send client text to outside AI services; run in own AI service | Calls private self-hosted FastAPI (`X-AI-Service-Secret`); zero third-party LLM API calls | **Compliant** |
| **AIR-09** | Record model name, version, and settings used in each evaluation | API returns `{ method, model, latencyMs }`; `ratings_sheet.csv` logs `method` + model ID + latency | **Compliant** |
| *Infra Note* | SRS Sec 2.4/5.1 mentions MongoDB & pre-trained model in production | Codebase uses PostgreSQL + Sequelize; production AI uses `baseline` due to 512 MB RAM | **Documented Architecture Deviation** |

---

## 6. Three Hands-On Exercises

1. **Exercise 1 (Trace Ownership Isolation):** Open `backend/src/modules/case/aiSummary.service.js` and explain what HTTP status codes are returned if (a) a `client` requests `/ai-summary`, (b) an `admin` requests it, and (c) an approved lawyer from another chamber requests it. What happens if a Law Firm delegates the case via `assignedLawyerId`?
2. **Exercise 2 (Hallucination Check Experiment):** Add a 4th synthetic case to a temporary copy of `cases_template.json` containing `"Next date fixed for 25-12-2026"`, run `python eval/run_eval.py`, and inspect `ratings_sheet.csv`. Verify that every digit in `summary` came from the input.
3. **Exercise 3 (Resilience Drill):** Run the backend and frontend locally **without** starting `ai-service`. Open "Add Diary Entry", verify the non-blocking message appears, and submit a diary entry manually to confirm normal operation (`AIR-05`).

---

## 7. Five Likely Viva Questions & Answers

1. **Q: Why does React call the Express backend instead of calling the Python FastAPI service directly?**  
   *A:* Calling Python directly from the browser exposes case data without server-side case-ownership checks, lets any client/outsider hit the AI endpoint, and exposes secrets. Routing through Express (`POST /api/v1/cases/:id/ai-summary`) enforces JWT authentication, lawyer/associate authorization, per-user rate limiting, and attaches the private `X-AI-Service-Secret` header server-to-server.
2. **Q: Why isn't `facebook/bart-large-cnn` or `Falconsai/text_summarization` running inside your deployed Render free-tier service?**  
   *A:* Render's Free Tier caps RAM at `512 MB`. Importing `torch` + `transformers` alone uses ~300–500 MB RAM, and `Falconsai/text_summarization` needs ~500 MB–1 GB while `bart-large-cnn` needs 3–4 GB RAM—which crashes the container. So we run a lightweight extractive `baseline` (`<50 MB` RAM) in production and support the Hugging Face models via `SUMMARIZER_MODE=model` for offline evaluation.
3. **Q: How do you guarantee that the AI never leaks one client's notes to another lawyer, or private chamber notes to the client?**  
   *A:* First, `assertLawyerCaseAccess` rejects clients and admins (`403`) and restricts access strictly to `caseRecord.lawyerId` or `caseRecord.assignedLawyerId`. Second, the SQL query filters strictly by `WHERE caseId = :id`. Third, summaries are never displayed in `CaseTimelineTab` or any client component.
4. **Q: How do you prevent the AI summary from becoming an unverified court record (`AIR-06`)?**  
   *A:* The backend `getPetitionSummary` endpoint never calls `CaseEntry.create`, and the summary is never written to PostgreSQL. It exists only in React state inside the modal until dismissed, or until the lawyer explicitly reviews, edits, copies it, and clicks "Record Entry".
5. **Q: What happens if the AI service hangs for 30 seconds before a hearing?**  
   *A:* `ai.service.js` wraps `fetch` with an `AbortController` set to `10000 ms` (10 seconds). After 10 seconds it aborts cleanly, returns `{ available: false, reason: 'timeout' }`, and `CaseEntriesTab.jsx` lets the advocate continue writing the entry manually (`AIR-05` / `NFR-03`).
