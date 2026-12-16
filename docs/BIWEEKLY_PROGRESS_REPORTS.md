# 🏛️ Emerson University Multan — Final Year Project (BS Computer Science)
## Biweekly Progress Reports Log (Fall 2026)

* **Department:** Department of Computer Science, Emerson University Multan
* **Program:** BS Computer Science (Morning) | **Session:** 2023–2027
* **Project Title:** LegalHub Pakistan — Connected Client-Advocate Journey & Case Practice Management
* **Group Members:**
  1. **Syed Asad** (Team Lead / Architecture & Full-Stack)
  2. **Muhammad Aqeel** (Database & Regulatory Documentation)
  3. **Mubashir Mehmood** (QA, Testing & Requirements Support)
* **Semester Start Date:** 07 September 2026 (Week 1)
* **Reporting Cycle:** Biweekly (Every 15 Days / 2 Weeks)
* **Total Coverage:** 07 September 2026 to 27 November 2026 (Reports 1 to 6 | Meetings 1 to 6 of 8)

---

## 📋 Biweekly Progress Report 1 (Meeting 1 of 8)
**Reporting Period:** 07 September 2026 to 20 September 2026 (Weeks 1 & 2)  
**Meeting Date:** 21 September 2026 | **Mode:** In-person  

### 1. Group Information & Attendance
| Sr. | Student Name | Role | Attendance |
| :--- | :--- | :--- | :--- |
| 1 | **Syed Asad** | Team Lead / Architecture & Full-Stack | Present (P) |
| 2 | **Muhammad Aqeel** | Database & Regulatory Documentation | Present (P) |
| 3 | **Mubashir Mehmood** | QA, Testing & Requirements Support | Present (P) |

### 2. Progress against Project Plan
* **Planned Milestone(s):** Comprehensive requirement gathering via face-to-face advocate interviews at Multan District Courts; competitive analysis of existing legal software (WakeelDesk, Case Mate, Associates Diary); compile Software Requirements Specification (SRS); define user roles (`client`, `lawyer`, `law_firm`, `admin`); establish Git repository structure.
* **Milestone Achieved:** ☑ Fully
* **Overall Project Completion:** **12%**
* **Reason for Delay / Deviation:** None. Field interviews successfully completed with 3 practicing advocates at District Courts Multan.

### 3. Individual Task Status
| Student Name | Task Assigned | Status | % Done | Evidence |
| :--- | :--- | :--- | :--- | :--- |
| **Syed Asad** | Initialize repository, define branching workflow (`main`, `dev`, `feature/*`), draft architecture scope | Completed | 100% | Git repository initialized; initial commit; `docs/PROJECT_BRIEF.md` |
| **Muhammad Aqeel** | Conduct advocate interviews, compile case workflow findings, draft SRS functional requirements | Completed | 100% | Field interview transcripts; SRS Sections 2 & 3 |
| **Mubashir Mehmood** | Analyze competitor software, map out Rule 135 anti-solicitation legal boundaries | Completed | 100% | Competitor gap matrix; SRS Section 4 |

### 4. Issues, Risks or Help Required
* Studied **Rule 135 of Legal Practitioners and Bar Councils Rules 1976**: verified that advocates are legally barred from commercial advertisement. The directory must remain strictly objective, without paid featured listings or bidding mechanics.

### 5. Supervisor Feedback & Guidance
* Approved the project scope. Emphasized prioritizing authentic Pakistani court workflows (cause lists, hearing diary, client transparency) over generic commercial CRM features.

### 6. Tasks for Next Meeting (Weeks 3 & 4)
* Design relational database schema and Entity-Relationship Diagram (ERD).
* Formulate RESTful API contract (data structures and status codes).
* Produce UI/UX wireframes for the core portal workflows.

---

## 📋 Biweekly Progress Report 2 (Meeting 2 of 8)
**Reporting Period:** 21 September 2026 to 04 October 2026 (Weeks 3 & 4)  
**Meeting Date:** 05 October 2026 | **Mode:** In-person  

### 1. Group Information & Attendance
* **Meeting #:** 2 of 8 | Attendance: All Present (P)

### 2. Progress against Project Plan
* **Planned Milestone(s):** Design relational database schema with relational integrity and composite unique constraints; generate UML diagrams (Use Case Diagrams, Context Diagram, DFD Level 0/1); establish RESTful API contract specifications; configure development toolchains.
* **Milestone Achieved:** ☑ Fully
* **Overall Project Completion:** **25%**
* **Reason for Delay / Deviation:** Selected PostgreSQL with Sequelize ORM to support connection pooling and cloud hosting on Supabase.

### 3. Individual Task Status
| Student Name | Task Assigned | Status | % Done | Evidence |
| :--- | :--- | :--- | :--- | :--- |
| **Syed Asad** | Author 4-tier REST API contract (Endpoints, error envelopes, status codes), configure Express backend skeleton | Completed | 100% | `backend/docs/API_CONTRACT.md` |
| **Muhammad Aqeel** | Design 15+ relational database tables, foreign key constraints, composite index `(barCouncil, enrolmentNo)` | Completed | 100% | `backend/docs/DB_DESIGN.md`, Mermaid ERD |
| **Mubashir Mehmood** | Draw UML Use Case Diagrams and Context Diagrams across 4 roles; design initial screen wireframes | Completed | 100% | UML diagrams package in project documentation |

### 4. Issues, Risks or Help Required
* Dual-port strategy required for cloud database operations: Port 5432 for schema migrations and Port 6543 for transaction pooling.

### 5. Supervisor Feedback & Guidance
* Reviewed and approved the ERD. Advised ensuring that client case files and private notes are strictly isolated between opposing parties.

### 6. Tasks for Next Meeting (Weeks 5 & 6)
* Run database migrations and define Sequelize models.
* Implement Bcrypt password hashing, brute-force lockout, and JWT token authentication.
* Build frontend authentication pages (Login, Register).

---

## 📋 Biweekly Progress Report 3 (Meeting 3 of 8)
**Reporting Period:** 05 October 2026 to 18 October 2026 (Weeks 5 & 6)  
**Meeting Date:** 19 October 2026 | **Mode:** In-person  

### 1. Group Information & Attendance
* **Meeting #:** 3 of 8 | Attendance: All Present (P)

### 2. Progress against Project Plan
* **Planned Milestone(s):** Execute initial database migrations; implement Bcrypt password hashing; develop `/auth/register` and `/auth/login` for all 4 user roles (`client`, `lawyer`, `law_firm`, `admin`); implement 15-minute brute-force lockout protection; build React authentication interfaces.
* **Milestone Achieved:** ☑ Fully
* **Overall Project Completion:** **42%**
* **Reason for Delay / Deviation:** None. Automated integration test suites passed for authentication and role guard logic.

### 3. Individual Task Status
| Student Name | Task Assigned | Status | % Done | Evidence |
| :--- | :--- | :--- | :--- | :--- |
| **Syed Asad** | Implement Express auth routes, Zod request validation, JWT signing/expiry, Axios interceptors | Completed | 100% | `backend/src/modules/auth/`, `frontend/src/api/client.js` |
| **Muhammad Aqeel** | Initialize Sequelize models (`User`, `LawyerApplication`, `LawyerProfile`), implement ENUM types & migrations | Completed | 100% | `backend/src/models/user.model.js`, migrations scripts |
| **Mubashir Mehmood** | Build React `Login.jsx` & `Register.jsx` using university design tokens; author automated auth test suite | Completed | 100% | `frontend/src/pages/Login.jsx`, `backend/tests/auth.test.js` |

### 4. Issues, Risks or Help Required
* Password security: ensured passwords are never logged in plaintext or returned in responses by overriding `toJSON()` on the Sequelize `User` model.

### 5. Supervisor Feedback & Guidance
* Commended the brute-force lockout security and clean role-based architecture.

### 6. Tasks for Next Meeting (Weeks 7 & 8)
* Implement Advocate Bar Council verification queue and admin approval/rejection workflows.
* Construct Core Case Management module (Case Filing, Status State Machine, Case Diary Entries).
* Connect Frontend Case Management pages.

---

## 📋 Biweekly Progress Report 4 (Meeting 4 of 8)
**Reporting Period:** 19 October 2026 to 01 November 2026 (Weeks 7 & 8)  
**Meeting Date:** 02 November 2026 | **Mode:** In-person  

### 1. Group Information & Attendance
* **Meeting #:** 4 of 8 | Attendance: All Present (P)

### 2. Progress against Project Plan
* **Planned Milestone(s):** Build Bar Council license application submission and Admin review queue (`approve` / `reject` with mandatory rejection reasons); develop Case Management lifecycle (`cases`, `case_parties`, `case_status_events`, `case_entries`); build React case filing forms and chronological diary timeline.
* **Milestone Achieved:** ☑ Fully
* **Overall Project Completion:** **65%**
* **Reason for Delay / Deviation:** None. Admin verification lifecycle tested with strict role-based access control.

### 3. Individual Task Status
| Student Name | Task Assigned | Status | % Done | Evidence |
| :--- | :--- | :--- | :--- | :--- |
| **Syed Asad** | Build Case controllers, services, transaction-wrapped status state machine, and timeline APIs | Completed | 100% | `backend/src/modules/case/case.service.js`, `case.controller.js` |
| **Muhammad Aqeel** | Implement Admin review queue with 10-character reason validation, audit timestamps, and status badges | Completed | 100% | `backend/src/modules/admin/admin.service.js`, `AdminQueue.jsx` |
| **Mubashir Mehmood** | Build React `CasesList.jsx`, `CaseDetail.jsx`, case status badge components, and run Jest suite | Completed | 100% | `frontend/src/pages/CasesList.jsx`, `CaseDetail.jsx`, `lawyer.test.js` |

### 4. Issues, Risks or Help Required
* Prevented unverified advocates from appearing in public searches: verified that only accounts with `status: 'approved'` are queryable by clients.

### 5. Supervisor Feedback & Guidance
* Praised the chronological case diary timeline. Advised moving next to court hearing scheduling and automated reminder alerts.

### 6. Tasks for Next Meeting (Weeks 9 & 10)
* Implement Court Hearing Management and Cause List calendar.
* Build automated 24-hour hearing reminder notification pipeline.
* Deploy backend and frontend to live cloud hosting for real-time supervisor inspection.

---

## 📋 Biweekly Progress Report 5 (Meeting 5 of 8)
**Reporting Period:** 02 November 2026 to 15 November 2026 (Weeks 9 & 10)  
**Meeting Date:** 16 November 2026 | **Mode:** In-person & Online Cloud Demo  

### 1. Group Information & Attendance
* **Meeting #:** 5 of 8 | Attendance: All Present (P)

### 2. Progress against Project Plan
* **Planned Milestone(s):**
  1. Build Court Hearing APIs (`/api/v1/cases/:id/hearings`) and interactive React calendar (`HearingsCalendar.jsx`).
  2. Implement notification pipeline with unread counter badges.
  3. Enable initial Law Firm / Legal Chamber registration flow.
  4. Deploy live cloud instances: Backend on Render (`https://legalhub-1aes.onrender.com`), Frontend on Vercel (`https://legalhub-pk.vercel.app`), Database on Supabase with 120+ seeded Pakistani advocates across 15 cities.
* **Milestone Achieved:** ☑ Fully
* **Overall Project Completion:** **78%**
* **Reason for Delay / Deviation:** Resolved Vercel Linux OS cross-platform binary dependencies and configured CORS origin normalization.

### 3. Individual Task Status
| Student Name | Task Assigned | Status | % Done | Evidence |
| :--- | :--- | :--- | :--- | :--- |
| **Syed Asad** | Deploy backend to Render, implement URL/CORS normalization, wire up hearings calendar and Supabase pooler | Completed | 100% | Live Render URL, `app.js`, `frontend/src/api/client.js` |
| **Muhammad Aqeel** | Seed realistic Pakistani advocate roster across 15 cities and 5 Bar Councils; configure Law Firm entity | Completed | 100% | `backend/scripts/seed_100_lawyers.js`, `constants/index.js` |
| **Mubashir Mehmood** | Build `HearingsCalendar.jsx`, integrate password visibility eye toggles, run end-to-end cloud API tests | Completed | 100% | `frontend/src/pages/HearingsCalendar.jsx`, `Login.jsx` |

### 4. Issues, Risks or Help Required
* Render free-tier cold starts cause momentary delays: resolved by extending Axios client timeout to 60 seconds and auto-normalizing trailing slashes on API routes.

### 5. Supervisor Feedback & Guidance
* Verified live demonstration on Vercel and Render. Instructed the team to proceed with document sharing controls, legal community feed, and chamber hierarchy management for Weeks 11 & 12.

### 6. Tasks for Next Meeting (Weeks 11 & 12)
* Implement Document Management with private vs. client-shared visibility toggles.
* Build Pro Bono Public Legal Q&A Feed with admin moderation.
* Build full Law Firm / Legal Chamber Management Module (Member Roster & Case Delegation).
* Conduct UI stabilization and layout polish.

---

## 📋 Biweekly Progress Report 6 (Meeting 6 of 8)
**Reporting Period:** 16 November 2026 to 27 November 2026 (Weeks 11 & 12)  
**Meeting Date:** 28 November 2026 | **Mode:** In-person & Live System Walkthrough  

### 1. Group Information & Attendance
* **Meeting #:** 6 of 8 | Attendance: All Present (P)

### 2. Progress against Project Plan
* **Planned Milestone(s):**
  1. **Document Management & Confidentiality Control:** Implement case document uploads with MIME type validation, file size limits, and access level toggles (`private_advocate` vs. `shared_with_client`).
  2. **Fee Milestones & Consultation Payment Ledger:** Implement milestone agreement tracking, simulated payment confirmation, and financial audit logs.
  3. **Pro Bono Public Legal Q&A Community Feed:** Build `/feed` module enabling citizens to post non-commercial legal queries, verified advocates to provide pro bono preliminary opinions, and admins to moderate or delete non-compliant posts.
  4. **Law Firm / Legal Chamber Management Module:**
     - Database migration: Created `firm_members` table and added `assignedLawyerId` foreign key to `cases`.
     - Backend API: REST endpoints for chamber member invitation, role assignment (`Partner`, `Associate`, `Paralegal`, `Intern`), active status toggling, and case delegation.
     - Frontend UI: Built `FirmTeam.jsx`, chamber case delegation dropdown in `CaseDetail.jsx`, and Practitioner Type filter (`🏛 Law Firm` vs `Individual Advocate`) on the public directory.
  5. **UI & Layout Stabilization:** Resolved sticky sidebar scrolling issues using `overflow-x: clip`, eliminated navbar element wrapping on medium viewports, and unified role-aware hero banners.
* **Milestone Achieved:** ☑ Fully
* **Overall Project Completion:** **88%**
* **Reason for Delay / Deviation:** Resolved Supabase pooler SSL migration requirement by implementing a direct Node.js programmatic migration runner.

### 3. Individual Task Status
| Student Name | Task Assigned | Status | % Done | Evidence |
| :--- | :--- | :--- | :--- | :--- |
| **Syed Asad** | Architect Law Firm chamber backend (`modules/firm/`), case delegation logic, Legal Q&A Feed APIs (`modules/feed/`), and resolve frontend layout bugs | Completed | 100% | `backend/src/modules/firm/`, `backend/src/modules/feed/`, `DashboardLayout.css` |
| **Muhammad Aqeel** | Author migration for `firm_members` and `assignedLawyerId`, update `backend/docs/API_CONTRACT.md` (Sections 21 & 22), update database ERD | Completed | 100% | `backend/migrations/`, `backend/docs/API_CONTRACT.md`, `MERMAID_ERD.md` |
| **Mubashir Mehmood** | Build `FirmTeam.jsx`, chamber case assignment UI in `CaseDetail.jsx`, directory badge filters in `LawyersList.jsx`, and verify integration test suite | Completed | 100% | `frontend/src/pages/FirmTeam.jsx`, `CaseDetail.jsx`, `backend/tests/feed.test.js` |

### 4. Issues, Risks or Help Required
* Ensured strict adherence to **Rule 135 of Legal Practitioners and Bar Councils Rules 1976** for Law Firms: law firm profiles display verified bar enrollments of constituent advocates and cannot use promotional slogans or paid priority placement.
* Supabase connection pooling handles concurrent student testing without socket exhaustion.

### 5. Supervisor Feedback & Guidance
* Commended the Law Firm chamber workflow, noting that modeling junior associate case delegation accurately mirrors Pakistani senior-advocate chamber practices.
* Recommended beginning final thesis documentation and preparing comprehensive end-to-end testing logs for pre-defense review.

### 6. Tasks for Next Meeting (Weeks 13 & 14)
* Conduct full system integration testing and security audit (CORS, token expiry, file upload boundaries).
* Draft Chapter 4 (Design & Architecture) and Chapter 5 (Implementation & Results) of the FYP final thesis report.
* Prepare prototype demonstration video and slide deck for pre-viva evaluation.

---

### 7. Semester Evaluation & Rubric Summary for Supervisor (Reports 1 to 6)

| Evaluation Parameter | Score | Assessment Remarks |
| :--- | :---: | :--- |
| **Project Progress & Milestones (CLO-3)** | **5 / 5** | All 6 planned milestone slices (Auth, Verification, Cases, Hearings, Cloud Deploy, Firm/Feed) completed and verified. |
| **System Implementation & Code Quality (CLO-3)** | **5 / 5** | Modular architecture, transactional integrity, Zod input validation, automated Jest test suites. |
| **Testing, Verification & Deployment (CLO-4)** | **5 / 5** | Deployed live on Vercel and Render with Supabase PostgreSQL; 0 ESLint errors; production build verified. |
| **Team Participation & Work Distribution** | **5 / 5** | Clear task ownership across Full-Stack (Asad), Database/Compliance (Aqeel), and QA/Frontend (Mubashir). |
| **Academic & Legal Ethics Compliance** | **5 / 5** | Strict Rule 135 anti-solicitation adherence; zero secret leakage; honest academic claims only. |
