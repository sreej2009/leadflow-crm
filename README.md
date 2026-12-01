# LeadFlow — mini CRM

Spring Boot 3 (Java 21) API + React 19 (Vite, TypeScript) SPA.

## Run it

```bash
# 1. Backend (http://localhost:8080) — H2 file database, seeded on first start
cd backend
./mvnw spring-boot:run          # Windows: mvnw.cmd spring-boot:run

# 2. Frontend (http://localhost:5173) — proxies /api to the backend
cd frontend
npm install
npm run dev
```

| Account | Email | Password |
|---|---|---|
| Admin | admin@leadflow.io | admin123 |
| Sales rep | sarah@leadflow.io | sales123 |
| Sales rep | marcus@leadflow.io | sales123 |

The login screen has one-click demo account buttons. Delete `backend/data/` to reset to fresh seed data.

```bash
cd backend && ./mvnw test       # 12 integration tests covering the business rules
cd frontend && npm run build    # type-check + production build
```

## Architecture

```
backend/src/main/java/com/leadflow
  domain/       JPA entities + enums. LeadStage owns the workflow (allowedNext / isTerminal)
  repository/   Spring Data repos, JPA Specifications for filtering, aggregate queries
  service/      All business rules + authorization scoping + activity recording
  security/     Stateless JWT (filter, principal, CurrentUser helper)
  web/          Thin controllers, DTO records with Bean Validation, global error handler
frontend/src
  api/          Typed fetch client + DTO types
  components/   App shell, modal (native <dialog>), toast, popover, shared UI
  pages/        Dashboard, Leads, Lead detail, Pipeline, Follow-ups, Login
  index.css     Design tokens + component styles (no UI framework)
```

**Request flow:** controller validates the DTO → service loads the lead *through the caller's scope* → applies rules → saves and appends an `Activity` row in the same transaction.

## Business rules (all enforced in the service layer)

| Rule | Where | Response |
|---|---|---|
| Stage workflow `New → Contacted → Qualified → Proposal Sent → Won/Lost` | `LeadStage.allowedNext()` | 422 |
| Lost allowed from any open stage; Won only from Proposal Sent | `LeadStage` | 422 |
| Won requires expected value > 0 (also can't drop a won deal to 0) | `LeadService` | 422 |
| Lost requires a non-blank reason | `LeadService.changeStage` | 422 |
| Won/Lost are terminal | `LeadService.changeStage` | 422 |
| New leads always start in New | `LeadService.create` | — |
| Duplicate prevention: email, case-insensitive | service check + DB unique constraint | 409 |
| Reps only see/modify their own leads | `CurrentUser.ownerScope()` ANDed into every query; single loads return **404** for others' IDs (no existence leak) | 404 |
| Only admins reassign owners; open follow-ups move with the lead | `@PreAuthorize` + service check | 403 |
| Follow-up due date not in the past; assignee must be lead owner or an admin | `FollowUpService` | 422 |
| Every create/update/stage/owner/follow-up change recorded to history | services | — |

Validation errors return `400` with `fieldErrors`; every error uses one JSON shape: `{status, error, message, fieldErrors, timestamp}`.

Search, filters (stage, owner, source), sorting (allow-listed fields) and pagination run in the database via Specifications + `Pageable`. Dashboard totals use `GROUP BY` aggregates.

## Advanced filters & saved views

- `POST /api/leads/search` takes the quick filters (`q`, `stage`, `ownerId`, `source`) plus
  `{ "match": "ALL" | "ANY", "conditions": [{ "field", "operator", "value", "value2" }] }` and the usual
  `page/size/sort/dir`. `GET /api/leads` is unchanged.
- `LeadFilterSpecs` compiles each condition into a JPA Criteria predicate (bound parameters, no string SQL),
  so filtering, paging and sorting all run in the database. Follow-up fields use correlated subqueries.
- The caller's ownership scope is ANDed **around** the whole condition group, so an ANY-match (or an
  `Owner is …` condition) can never widen what a sales rep can see.
- `GET /api/leads/filter-fields` is the single source of truth for each field's type, allowed operators and
  value options; the UI renders from it, so invalid combinations (e.g. `Company > 5`) can't be offered, and
  the server rejects them anyway with a clear 400.
- Saved views (`/api/saved-views`) store only the filter definition as JSON per user, never lead data.
  One optional default view per user is applied on an unfiltered visit to Leads.
- Filter state lives in the URL (`match`, `cond` JSON, `view`), so filtered lists survive reload/back and can be shared.

Trade-off: conditions are a flat ALL/ANY list (no nested groups) — enough for CRM list views, and simple to explain.

## Assumptions & trade-offs

- **Lost from any open stage**: a deal can die at any point; Won only after a proposal.
- **No backward moves**: keeps the workflow strict and the history honest. Easy to relax in `LeadStage`.
- **H2 file DB + `ddl-auto=update`**: zero setup for the interview. Production would use Postgres + Flyway.
- **JWT in localStorage**: simple for an SPA demo; an httpOnly cookie would be the hardened choice.
- **Pipeline drag & drop** uses the native HTML5 API and calls the same `/stage` endpoint, so the backend still decides validity. Each card also has a "Move to" menu for keyboard/touch users.
- **"Today"** for follow-ups uses the server's timezone.
