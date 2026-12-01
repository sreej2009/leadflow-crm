# AI usage

## Summary

I built LeadFlow with an AI coding assistant. I owned the product: I decided what to build, wrote a requirement spec
for every feature, set the design direction, made the architecture and product decisions, tested each step in the
browser, reported the bugs I found and did the deployment setup. The assistant turned my specs into code, tests and
documentation, and ran the builds and test suites. I reviewed everything before accepting it.

## Tools

- **Claude Code** (the Claude Opus model, in the VS Code extension): used to implement code from my specs, write
  tests, run builds and tests, and prepare the git commits.
- **Render** (the deployment I set up): a Blueprint deploy that I connected and synced from the Render dashboard.
- **LeadFlow doesn't call an AI service at runtime.** The in-app AI helper runs in a deterministic demo mode that is
  clearly labelled as such (see README §14).

## How I worked

For each feature, I followed the same loop:

1. **Spec:** I wrote detailed requirements: fields, business rules, permissions, UI behaviour, edge cases, and what
   must *not* happen. Examples: "never rely only on frontend hiding buttons"; "don't fake AI output"; "don't claim
   WhatsApp delivery".
2. **Implementation:** the assistant implemented it.
3. **Review:** I checked the result in the browser, as admin, Sarah and Marcus, on desktop and mobile.
4. **Feedback:** I sent screenshots and corrections until the result was right.

The order I built in:

1. Core CRM: auth, leads, stage rules, follow-ups, permissions, pipeline, dashboard and history.
2. Login page redesign, from a reference image I provided.
3. App shell, sidebar and header, from a reference image. I then asked for a collapsible sidebar.
4. Leads page: advanced filters and saved views.
5. Lead detail page: stage stepper, timeline and actions drawer.
6. Pipeline and Follow-ups pages, including follow-up filters, which I requested mid-way.
7. Dashboard redesign. I rejected the first version because it looked "AI-generated" and asked for something closer
   to what an experienced developer would build.
8. GitHub checkpoint and a permanent Render deployment.
9. Part C: AI helper, Won → Project, CSV import, lead export, tests and one-command start.
10. Projects page redesign.
11. Internal team chat and WhatsApp communication with leads.
12. Leads table showing every lead detail, with column order and visibility set by the user.

## Decisions I made

**Product and UX**

- INR everywhere.
- The dashboard shows only real data. No fake trend percentages or made-up numbers.
- Navigation only includes pages that exist. Reports, Team and Settings were left out.
- The timeline shows what changed, from which value to which value.
- Edit stays in the lead header. I asked for it to be removed from the actions drawer, where it was duplicated.
- Follow-ups get filters.
- Leads table:
  - shows every lead detail;
  - the user decides the column order and which columns are visible;
  - the user's layout is kept as their default.

**Architecture and security**

- Every permission is enforced in the backend. A rep gets 404 for another rep's records, so the API doesn't reveal
  they exist.
- AI requests go through the backend:
  - there is a provider abstraction;
  - there is no API key in the code or the browser;
  - demo mode is clearly labelled.
- WhatsApp:
  - It is a separate feature from team chat, with separate data.
  - It uses a provider abstraction with a labelled demo mode, and never claims a message was delivered.
  - "Open in WhatsApp" is the honest fallback.
- Sharing a lead or project in chat must never leak it to someone who isn't allowed to view it.

**Process**

- Don't reset or delete existing demo data.
- Never commit secrets, `.env` files, database files or build output.
- Never force-push.
- I chose not to install browser-automation tools (Playwright). I did the UI checks myself in the browser.

## Important prompts (paraphrased)

1. **Core build:**
   - "Build LeadFlow, a mini CRM: Spring Boot + React. Seed 1 admin and 2 reps.
   - Lead CRUD with validation, search, stage and owner filters with server-side pagination.
   - The stage workflow with Won/Lost rules, duplicate prevention and follow-ups.
   - Reps see only their own leads, enforced in the backend.
   - A pipeline, a dashboard and lead history."
2. **Timeline:** "The timeline should show what was changed, from which value to which value."
3. **Part C:**
   - "Add the AI helper (backend-handled, provider abstraction, no hardcoded key, demo mode clearly labelled).
   - Won → Project with a starter checklist.
   - CSV import with row-level failures.
   - Lead export that respects filters and permissions.
   - Tests and a one-command start."
4. **Communication:** "Implement both an internal team chat and WhatsApp communication with leads. They are two
   different features, both enforced by backend permissions, and WhatsApp delivery must never be faked."
5. **Leads table:** "The lead table should show all the details, like email and number, and I should be able to
   decide which column comes first and which second, and what the default is."

## Problems I caught, and what was changed

These are real issues from this project. I found most of them while testing in the browser. The rest were caught by
the type checker or the tests.

- **`ReassignModal is not defined` in the browser console.** It appeared when the reassign dialog was extracted
  into its own component. I flagged it and made sure it was fixed for good; the strict TypeScript build now catches
  this kind of error.
- **Login failed with "Request failed (500)" locally.** I reported it with a screenshot. The cause was that the
  backend had been stopped to run the tests and wasn't restarted. It was restarted, and no code was wrong.
- **"[regression]" test messages appeared in my team chat.** I spotted them and asked what they were. They had been
  left by an automated live check. They were removed locally and on live, and test chat messages are no longer sent
  on the live site.
- **"Won this month" showed ₹0 on the dashboard.** The seed data had closed every won deal in the previous month,
  so the seeder was adjusted.
- **Adding new history event types failed on the existing database** (a 409 error). Enum columns had been created
  as native H2 `ENUM` types. They are now stored as `VARCHAR`, so new values work without a migration.
- **The JWT filter was registered twice.** It had been declared as a Spring `@Component`, so Spring Boot registered
  it a second time. It is now created only in `SecurityConfig`.
- **The timeline would have crashed on "project created" events.** The type checker caught the missing case before
  release.
- **`npm start` failed on Windows** (`'mvnw.cmd' is not recognized`). The launcher was fixed to use an absolute
  path.
- **UI issues I raised from screenshots:**
  - the sidebar close button showed on desktop;
  - dropdown menus were clipped inside scrolling areas;
  - Edit was duplicated in the actions drawer;
  - the dashboard and Projects page looked too generic.

## Review and testing

I didn't accept any generated code without checking it. Before each commit:

- **Automated tests:** 44 backend integration tests (`mvnw test`), plus the strict TypeScript build and ESLint
  (`npm run build`, `npm run lint`).
- **API regression scripts:** run locally and against the live site, covering:
  - authentication and permissions;
  - CRUD, duplicates and stage rules;
  - follow-ups;
  - AI scoping;
  - Won → Project;
  - import and export;
  - pipeline and dashboard;
  - team chat, sharing and WhatsApp.

  They delete the temporary data they create.
- **Browser checks:** I tested in the browser myself, as the three demo users, on desktop and mobile widths. No
  automated browser tests were used.
