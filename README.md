# LeadFlow — Mini CRM

## 1. Project overview

LeadFlow is a small sales CRM. Sales reps track leads from first contact to a won or lost deal, schedule
follow-ups, and see their pipeline. An admin sees the whole team and can reassign work. When a deal is won,
LeadFlow creates a delivery project with a starter checklist. Reps can import and export leads as CSV. A
built-in AI helper suggests the next step and drafts follow-up emails or WhatsApp messages.

- **Live:** https://leadflow-crm-j3eo.onrender.com
- **Repository:** https://github.com/sreej2009/leadflow-crm (private)

## 2. Tech stack

| Layer | Choice |
|---|---|
| Backend | Java 21, Spring Boot 3.3, Spring Security (stateless JWT, jjwt), Spring Data JPA / Hibernate 6, Bean Validation |
| Database | H2 (file mode, `./data/leadflow`), schema managed by `ddl-auto=update` |
| Frontend | React 19, TypeScript (strict), Vite 6, React Router 6, lucide-react icons, hand-written CSS (no UI framework) |
| Tests | JUnit 5, Spring Boot Test, MockMvc (33 integration tests) |
| Deploy | One Docker image (the frontend is built into the Spring Boot static resources) on Render |

## 3. Architecture

```
React SPA ──fetch /api (JWT bearer)──▶ Spring Boot
                                        ├─ web/        thin controllers + DTO records (Bean Validation)
                                        ├─ service/    every business rule, ownership scoping, history
                                        ├─ ai/         AiProvider abstraction + deterministic demo provider
                                        ├─ csv/        RFC 4180 parser/writer (import + export)
                                        ├─ repository/ Spring Data + JPA Specifications (DB-side filter/sort/page)
                                        ├─ security/   JWT filter, principal, CurrentUser.ownerScope()
                                        └─ domain/     JPA entities; LeadStage owns the workflow
```

**Request flow:** the controller validates the DTO. The service loads the record *through the caller's scope*,
applies the rules, saves, and records an `Activity` row in the same transaction. Errors use one JSON shape:
`{status, error, message, fieldErrors, timestamp}`.

In development, Vite serves the SPA on :5173 and proxies `/api` to :8080. In production, one JVM serves both
(`SpaController` forwards client routes to `index.html`).

## 4. Features

- JWT login with seeded accounts (no sign-up).
- Leads:
  - create, edit and delete;
  - search, quick filters, advanced filters and saved views;
  - server-side pagination and sorting.
- Stage workflow with enforced rules, a progress stepper and a pipeline board (drag and drop plus a "Move to" menu).
- Follow-ups:
  - create, edit, reschedule, reassign and complete;
  - a list with filters;
  - an overdue badge in the sidebar.
- Role-scoped dashboard: KPIs, stage breakdown, sales trend and due follow-ups.
- Lead history timeline with actor, timestamp and before→after values.
- AI helper (Part C): suggest next step, draft follow-up email, draft WhatsApp message.
- Won → Project with a starter checklist, and a Projects page (Part C).
- CSV import with per-row error reporting (Part C).
- **Additional:** CSV export of the current filtered view, and WhatsApp click-to-chat links.

## 5. Roles and permissions

| Capability | Admin | Sales rep |
|---|---|---|
| See leads, follow-ups, projects, dashboard and pipeline | Everyone's | **Own only** |
| Create a lead | For any owner | Owned by themselves only |
| Edit, delete or change the stage of a lead | Any | Own only |
| Reassign a lead's owner | ✅ | ❌ (403) |
| Import CSV | Any owner via the `owner` column | Rows must be their own (or blank) |
| Export CSV | Everything matching the filters | Only their own leads matching the filters |
| AI helper / project checklist | Any lead / project | Own only |

All of this is enforced **in the backend**. `CurrentUser.ownerScope()` returns `null` for an admin and the
user's id for a rep. It is ANDed into every query. When a rep requests a record they don't own, the API
returns **404**, so it doesn't reveal that the record exists. Hiding buttons in the UI is only a convenience.

## 6. Login credentials

| Role | Email | Password |
|---|---|---|
| Admin | admin@leadflow.io | admin123 |
| Sales rep | sarah@leadflow.io | sales123 |
| Sales rep | marcus@leadflow.io | sales123 |

The login page has one-click demo account buttons. These are demo accounts only.

## 7. Lead management

- **Fields:** name, company, email, phone, source (Website / Referral / Cold Call / Other), expected deal value (INR),
  stage and owner. New leads always start in **New**.
- **Validation (400 with field errors):** required name, company, email and source; valid email; value ≥ 0;
  length limits.
- **Duplicate prevention (409):** email is unique, case-insensitive. This is checked in the service and backed by a
  database unique constraint. CSV import applies the same check, both against existing leads and within the file.
- **Delete:** removes the lead together with its follow-ups, history and project.

## 8. Search and filtering

- Quick search on name/company, plus stage, owner and source filters.
- Advanced filters (`POST /api/leads/search`):
  - ALL/ANY conditions over typed fields (text, number, date, enum, follow-up fields);
  - compiled to JPA Criteria predicates with bound parameters.
- Filtering, sorting (allow-listed fields) and pagination all run **in the database**, so the list stays fast with
  thousands of leads.
- The ownership scope wraps the whole condition group. An ANY match or an `Owner is …` condition can never widen
  what a rep sees.
- Saved views store only the filter definition, per user, with an optional default view. Filter state lives in the
  URL, so a reload or the back button keeps it.

## 9. Stage workflow

`New → Contacted → Qualified → Proposal Sent → Won / Lost`

| Rule | Response |
|---|---|
| Only the next stage is allowed (no skipping, no moving backwards) | 422 |
| Lost is allowed from any open stage; Won only from Proposal Sent | 422 |
| Won requires an expected value > 0 (a won deal can't be edited down to 0) | 422 |
| Lost requires a non-blank reason | 422 |
| Won and Lost are final | 422 |

The rules live in `LeadStage.allowedNext()` and `LeadService.changeStage`. The pipeline board and the stepper
call the same endpoint, so the backend always decides whether a move is valid.

## 10. Follow-ups

- Title, due date, assignee (the lead owner or an admin) and completion.
- The due date can't be in the past.
- Shown on the lead page and on the Follow-ups page, which has Overdue / Today / Upcoming / Completed views and filters.
- Can be edited, rescheduled, reassigned, completed and reopened. Every change is recorded in the lead history.
- When an admin reassigns a lead, its open follow-ups move with it.

## 11. Pipeline

One column per stage, each with a lead count and the column's total value in INR. Leads move by drag and drop,
or with a keyboard- and touch-friendly "Move to" menu. Invalid moves are rejected by the API and the error is
shown to the user. The pipeline is scoped by role.

## 12. Dashboard

Role-scoped numbers:

- total leads;
- open pipeline value;
- won this month (count and value);
- win rate (Won ÷ closed deals);
- overdue follow-ups;
- leads per stage;
- a monthly sales trend;
- follow-ups due soon.

Totals come from `GROUP BY` aggregates in the database.

## 13. Lead history

The system records these events automatically, each with the actor and a timestamp:

- creation;
- field edits, stored as before → after values per field;
- stage changes, including the lost reason;
- owner changes;
- follow-up events (created, edited/rescheduled/reassigned, completed, reopened);
- project creation.

The lead page shows them as a grouped timeline.

## 14. AI helper (Part C)

The **AI Assistant** card on the lead page has three actions:

- **Suggest next step**
- **Draft follow-up email**: subject and body, with a "Open in email" button that opens a mailto: link
- **Draft WhatsApp message**: with an "Open in WhatsApp" button that opens a wa.me link. The rep sends the message
  themselves.

How it works:

- The browser calls `POST /api/leads/{id}/ai/{next-step|follow-up-email|whatsapp-message}`. **The backend** loads the
  lead through the caller's permission scope, so a rep can't run the AI on another rep's lead. It then builds a
  context: stage, value, days in stage, open and overdue follow-ups, completed follow-ups and recent history.
- `AiProvider` is a small interface. `AiPromptBuilder` already builds the full prompt that a real model would receive.
- **No AI provider is connected.** The app ships with `DemoAiProvider`, a deterministic rule-based generator, and
  the UI labels every result **"Demo mode"**. The response includes `mode: "DEMO"`.
- No API key is stored in the code or sent to the browser. To use a real model, add an `AiProvider` bean marked
  `@Primary` that reads its key from an environment variable. The controller, service and UI don't need to change.

## 15. Won → Project workflow (Part C)

When a lead moves to **Won**, the server creates a project **in the same transaction**:

- name: "<Company> — Onboarding";
- owner: the lead owner;
- checklist: **Kickoff call → Collect requirements → Send invoice**.

The project also:

- records a `PROJECT_CREATED` event in the lead history;
- has at most one per lead: the `lead_id` column is unique and creation is idempotent;
- isn't created if the Won transition fails, because the whole transaction rolls back;
- follows the lead's owner when an admin reassigns the lead;
- is deleted together with its lead.

On startup, a one-time additive backfill creates projects for Won leads that existed before this feature.
Checklist items can be ticked off on the lead page or on the **Projects** page. A project shows as Completed when
every item is done.

## 16. CSV import (Part C)

**Leads → Import** accepts a `.csv` file of up to 2 MB and 2,000 rows. A template download is available.

- **Required columns:** `name, company, email, source, expectedDealValue`
- **Optional columns:** `phone, stage, owner, lostReason`
- Header names are flexible. For example, `Expected Value` is accepted. Source and stage accept their labels (`Cold Call`,
  `Proposal Sent`).

Every row is validated independently. Valid rows are imported. Each failed row is reported with its file line
number (the header is row 1), for example:

```
Row 3 — Missing company
Row 8 — Duplicate email: a lead with "x@y.com" already exists
Row 9 — Won requires an expected deal value greater than 0
```

Rows are checked for:

- missing fields;
- invalid email, source, stage or value;
- an unknown owner;
- a rep importing rows for another owner;
- Won with a value of 0;
- Lost without a reason;
- duplicates, both in the database and within the file.

Imported leads get a history entry, and a project if they are Won. The parser handles quoted fields, commas,
CRLF line endings and a UTF-8 BOM.

## 17. Lead export (additional feature)

**Leads → Export** downloads `leadflow-leads-YYYY-MM-DD.csv` for **exactly the current view**: search, quick
filters, advanced filters and sort.

- It uses the same `LeadService.search` as the list, so reps only ever export their own leads.
- Columns: name, company, email, phone, source, value, stage, owner, owner email, next follow-up, open follow-up count,
  lost reason, created date, updated date and closed date.
- Values are escaped per RFC 4180. Cells that start with `= + - @` are prefixed with `'` to prevent spreadsheet
  formula injection; phone numbers are left as they are. The file includes a UTF-8 BOM so Excel opens it correctly.
- Exports are capped at 10,000 rows. Above that, the API returns 422 and asks you to narrow the filters.

## 18. Automated tests

```bash
cd backend && ./mvnw test        # Windows: mvnw.cmd test
```

There are **33 integration tests** (Spring Boot plus MockMvc against an in-memory database), all passing:

| Class | Tests | Covers |
|---|---|---|
| `LeadBusinessRulesTest` | 14 | stage flow, Won/Lost rules, final stages, duplicates, rep isolation (404), admin reassign, follow-up rules, history with before/after values |
| `LeadAdvancedFilterTest` | 12 | every filter operator, ALL/ANY, scope can't be widened, validation of bad conditions, saved views |
| `PartCFeaturesTest` | 6 | AI context and permission scoping, Won → Project (checklist, no duplicates, rollback, reassign, delete), CSV import row errors and owner rules, export filters, scoping and escaping |
| `MoneyFormatTest` | 1 | Indian number grouping in history messages |

Frontend: `npm run build` (type check plus production build) and `npm run lint` both pass.

## 19. One-command startup

```bash
npm start            # from the repository root; needs Java 21 and Node 18+
```

`scripts/dev.mjs` does the following:

- installs the frontend dependencies on the first run;
- starts the Spring Boot API on :8080 and Vite on :5173;
- prefixes their logs with `[api]` and `[web]`;
- stops both on Ctrl+C.

It doesn't need any extra npm packages and works on Windows, macOS and Linux. If port 5173 is busy, Vite picks the
next free port and prints it.

## 20. Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `LEADFLOW_JWT_SECRET` | **Yes in production** | HMAC key that signs JWTs (≥ 32 bytes). Locally, a clearly marked demo default is used. On Render, `render.yaml` sets `generateValue: true`, so Render generates it and it is never stored in the repository. |
| `PORT` | No | HTTP port (defaults to 8080). Render sets this. |

The project has no `.env` file and no AI key. A real AI provider would read its key from its own variable (see §14).

## 21. Local setup

The quickest way is `npm start` (§19). To run the two parts separately:

```bash
cd backend && ./mvnw spring-boot:run              # http://localhost:8080
cd frontend && npm install && npm run dev         # http://localhost:5173 (proxies /api)
```

On the first start, the backend seeds 3 users and a set of demo leads, follow-ups and history into `backend/data/`.
That folder is git-ignored. Deleting it resets the app to fresh seed data.

## 22. Production setup

- `Dockerfile` (multi-stage):
  1. Node builds the SPA.
  2. Maven packages the Spring Boot jar with the SPA inside it.
  3. A slim JRE 21 image runs the jar.
- `render.yaml` is a Render Blueprint with one free web service, health check `/api/health`, and a generated
  `LEADFLOW_JWT_SECRET`.
- Render redeploys automatically on every push to `main`.

## 23. GitHub repository

https://github.com/sreej2009/leadflow-crm (private; access on request)

## 24. Live URL

https://leadflow-crm-j3eo.onrender.com. Sign in with any account from §6. On the free plan, the first request after
a period of inactivity takes about 30–60 seconds while the service wakes up.

---

## Task requirement checklist

| # | Requirement | Status | Details |
|---|---|---|---|
| 1 | Login | Done | JWT login, 1 admin and 2 reps seeded, no sign-up; wrong password gives 401 |
| 2 | Lead CRUD | Done | All required fields, Bean Validation with field errors, edit, delete |
| 3 | Search / filter | Done | Name/company search, stage and owner filters, plus advanced filters; DB-side paging and sorting |
| 4 | Stage flow | Done | Strict sequence; Won needs value > 0; Lost needs a reason; Won/Lost are final; all enforced server-side |
| 5 | Duplicate prevention | Done | Case-insensitive unique email (service check and DB constraint); also applied to CSV import |
| 6 | Follow-ups | Done | Title, due date, assignee, mark done; shown on the lead page and the Follow-ups page |
| 7 | Backend permissions | Done | Owner scope on every query, 404 on others' records, admin-only reassign; covered by tests |
| 8 | Pipeline | Done | Stage columns with count and total value; drag and drop plus a "Move to" menu, validated by the API |
| 9 | Dashboard | Done | Leads per stage, open pipeline value, won this month, overdue follow-ups; scoped by role |
| 10 | Lead history | Done | Stage, owner, follow-up, edit (before→after) and project events, with actor and timestamp, recorded automatically |
| 11 | AI helper | Partial | Next step, email and WhatsApp drafts generated server-side from real lead context, behind a provider interface. **No AI provider is connected**: output comes from a deterministic, clearly labelled demo provider. |
| 12 | Won → project + checklist | Done | Created server-side in the Won transaction; 3-item checklist; no duplicates; Projects page |
| 13 | CSV import + row failures | Done | Imports valid rows and reports each failure as "Row N — reason"; respects roles |
| 14 | Automated tests | Done | 33 backend integration tests, all passing |
| 15 | One-command start | Done | `npm start` at the repository root |
| + | Lead export (additional) | Done | CSV of the current filtered view, scoped by role, escaped, date-stamped filename |

## Known limitations

- **No live AI model:** the AI helper runs in demo mode (see §14). Plugging in a provider is a single bean.
- **Live data is not permanent:** the free Render plan has no persistent disk. The H2 file resets to seed data when
  the service redeploys or restarts, so changes made on the live site are temporary.
- **H2 with `ddl-auto=update`** keeps setup at zero, but a production deployment should use Postgres with Flyway
  migrations.
- **The JWT is stored in `localStorage`** and there is no refresh token: tokens expire after 12 hours and the user
  signs in again. An httpOnly cookie would be the hardened option.
- **WhatsApp messages are not sent by LeadFlow:** it opens WhatsApp with the drafted text and the rep sends it.
  Sending from the app would need the WhatsApp Business API.
- **Projects are a starter checklist only:** there are no custom tasks, due dates or project assignees yet.
- **"Today"** for follow-ups uses the server's timezone.
- **No automated frontend tests:** the UI was checked manually, and the API was regression-tested with a script.

## Assumptions

- Lost is allowed from any open stage; Won only after a proposal; stages never move backwards.
- An admin can also own leads. A follow-up's assignee is the lead owner or an admin.
- Money is in INR with Indian digit grouping.
- A rep's CSV import can't create leads for other reps (rows with another owner fail, and the rest of the file still imports).

## If I had 2 more hours

1. Connect a real AI provider (for example Claude via the Anthropic SDK) behind `AiProvider`, with a timeout and a
   fallback to demo mode.
2. Postgres plus Flyway on a persistent database, so live data survives redeploys.
3. A few Playwright smoke tests for login, lead create, stage move and import.
4. Import preview: show the validation results before committing, and let the user fix and retry the failed rows.
