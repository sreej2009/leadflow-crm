# AI usage

## Tools

- **Claude Code** (the Claude Opus model, in the VS Code extension) was the main tool. It wrote most of the code and
  tests, ran the builds and tests, made the git commits and set up the Render deployment.
- **LeadFlow itself doesn't call an AI service.** The in-app AI helper runs in a clearly labelled deterministic
  demo mode (see README §14).

## How AI was used

I worked iteratively. I gave a written spec for each area, Claude Code implemented it, and then I reviewed the result
in the browser and asked for corrections. In order, the areas were:

1. the backend and core features;
2. a redesign of the login page;
3. the app shell, sidebar and header;
4. the Leads page with advanced filters and saved views;
5. the lead detail page and timeline;
6. the pipeline;
7. the follow-ups page;
8. the dashboard;
9. deployment;
10. the Part C features (AI helper, Won → Project, CSV import) and lead export;
11. a redesign of the Projects page;
12. internal team chat (Messages) and WhatsApp with leads.

Claude Code also ran the verification steps: `mvnw test`, `npm run build`, `npm run lint`, and HTTP regression
scripts against the running API.

## Important prompts (paraphrased)

1. **Initial build:** "Build LeadFlow, a mini CRM: Spring Boot + React. Seed 1 admin and 2 reps. Lead CRUD with
   validation, search, stage and owner filters with server-side pagination, the stage workflow with Won/Lost rules,
   duplicate prevention and follow-ups. Reps see only their own leads, and this must be enforced in the backend. Add a
   pipeline, a dashboard and lead history."
2. **Timeline detail:** "The timeline should show what was changed, from which value to which value." This led to
   storing structured before→after values for each field on every history event.
3. **Advanced filters:** "Add advanced filters and saved views to the Leads page." The key constraint was that
   filters must run in the database and must never widen what a rep can see.
4. **Part C:** "Add the AI helper (backend-handled, provider abstraction, no hardcoded key, demo mode clearly
   labelled), Won → Project with a starter checklist, CSV import with row-level failures, lead export that respects
   filters and permissions, tests and a one-command start."
5. **WhatsApp:** "Add a WhatsApp follow-up similar to the email one." This became an AI draft plus a WhatsApp
   click-to-chat link. The rep sends the message.
6. **Team chat and WhatsApp:** "Implement both an internal team chat and WhatsApp communication with leads. They are
   two different features. Enforce permissions in the backend, share lead and project cards only with people
   allowed to see them, use a provider abstraction with a clearly labelled demo mode, and never fake WhatsApp
   delivery."

## Where the AI output was wrong or poor, and what changed

These are real issues from this project, caught by testing, by the type checker or by my review:

- **New history event types broke on the existing database.** Hibernate had mapped the enum columns as H2 native
  `ENUM` types. When a new event type (`FOLLOW_UP_UPDATED`) was added, saving it failed with a 409 on the
  already-created database. The fix was to map enum columns as `VARCHAR` (`@JdbcTypeCode(SqlTypes.VARCHAR)`), so
  adding values doesn't need a migration.
- **The JWT filter was registered twice.** It was first written as a Spring `@Component`, so Spring Boot also added
  it as a servlet filter outside the security chain. It is now created only inside `SecurityConfig`.
- **"Won this month" showed ₹0 on the dashboard.** The generated seed data closed every won deal in the previous
  month, so the KPI looked broken. The seeder was adjusted so the demo is meaningful.
- **`ReassignModal is not defined` at runtime.** This happened while the reassign dialog was being extracted into
  its own component. It was fixed by importing it where it's used. TypeScript strict mode now catches this kind of
  error in `npm run build`.
- **Project-created events would have crashed the timeline.** The type checker caught that the exhaustive `switch`
  over activity types had no case for the new `PROJECT_CREATED` type. Cases and icons were added before release.
- **The one-command start failed on Windows** (`'mvnw.cmd' is not recognized`). The launcher was changed to call
  the wrapper by its absolute path.
- **Login failed with "Request failed (500)" locally.** Claude Code stopped the local backend to run the test suite and
  didn't restart it, so the Vite proxy had nothing to forward to. I reported it with a screenshot, and the backend
  was restarted. No application code was wrong.
- **Script edits broke code.** Some shell-based bulk edits mangled TypeScript template literals (the URLs in new API
  client methods came out empty), and some failed on quoting. Reading the result back showed the damage, and it was
  redone with exact file edits before the type check ran.
- **A test used invalid data.** A new WhatsApp test created a lead with the phone `12345`, but the existing lead
  validation rejects it. The test was changed to `123456`: a valid lead phone that is still too short for WhatsApp.
- **UI review:**
  - dropdown menus were clipped inside scrolling containers (they now use fixed positioning and flip upwards
    near the bottom of the screen);
  - the sidebar close button appeared on desktop;
  - the Lead Actions drawer duplicated the Edit button, which I asked to remove.

## Decisions I made

- **INR everywhere.** The dashboard shows only real data, with no fake trend percentages. Navigation items for
  pages that don't exist (Reports, Team, Settings) were left out.
- **Product details:**
  - timeline entries show before → after values;
  - Edit stays in the lead header and is not repeated in the actions drawer;
  - follow-ups get filters;
  - the dashboard should look like the work of an experienced developer, not a generic AI template.
- **The AI helper stays honest.** It runs on the backend, has no API key in the code, and is labelled demo mode
  instead of pretending to be a live model.
- **WhatsApp:** at first, draft the message and open WhatsApp, with no automatic sending. Later I asked for a full
  WhatsApp workflow. It stays in labelled demo mode until real WhatsApp Business credentials are added on the
  server, and "Open in WhatsApp" remains as the fallback.
- **Team chat and WhatsApp are separate features**, with separate data. Sharing a lead or project in chat must never
  leak it to someone who can't view it.
- **The Projects page** should look like the work of an experienced developer: a summary strip, status tabs, search,
  and clearer tiles.
- **Hosting:** a permanent deployment on Render, from a private GitHub repository.
- **No browser-automation tooling was installed for QA.** I declined the Playwright install. UI checks were done
  manually.

## Review and testing

All generated code was reviewed, and it was tested before each commit:

- 44 backend integration tests (`mvnw test`);
- the TypeScript strict build and ESLint (`npm run build`, `npm run lint`);
- a 26-check HTTP script for team chat, sharing, WhatsApp and the AI WhatsApp drafts;
- a 51-check HTTP regression script against the running app, covering:
  - authentication and permissions;
  - CRUD, duplicates and the stage rules;
  - follow-ups;
  - AI scoping;
  - Won → Project;
  - import and export;
  - pipeline and dashboard.

Its temporary records were deleted afterwards, and no seed or demo data was reset.

No browser automation was used, so the layouts at each screen size were not checked automatically.
