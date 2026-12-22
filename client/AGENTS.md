# Client agent instructions

Read the root `AGENTS.md` first. These instructions apply to all work under
`client/`, including when the agent starts from the repository root.

## Ownership

The client agent owns `client/` and `docs/development/client.md`: React screens, UI
components, forms, query hooks, API-facing types, styles, PWA assets, build
configuration, and Playwright tests. Coordinate API contract changes with the
backend agent before changing request or response assumptions. Backend guidance
is in `docs/agents/backend.md` at the repository root. Feature guides under
`docs/guides/` are shared with the backend agent; update the guide for any
client workflow you add or change.

## Setup and commands

Use Node.js 22.12 or newer/npm; Node 24 is recommended. Run from `client/`:

```bash
npm install
npx playwright install chromium
npm run dev
npm run build
npm run test:unit
npm run test:browser
```

The client needs no environment variables: it calls `/api` and `/cable` on its
own origin, and Vite passes them to Rails at `http://127.0.0.1:3000`.

## Development guidelines

- Consult the sections of `docs/development/client.md` and the feature guides in
  `docs/guides/` relevant to the task. Update `docs/development/client.md` in place when
  setup, routes, or client structure change, and the matching feature guide
  when a workflow is added or changed. Routine styling tweaks and behavior-preserving refactors
  require no update to the guide.
- Import response types from `@api/types`. They are generated from the API's
  serializers into `src/api/types/`; regenerate them, never edit them. Keep
  request payloads, form values, and response shapes the generator does not
  cover in `client/src/types.ts`, and HTTP calls in the domain modules of `client/src/api/`.
- Responses carry codes, not text. Word every error code, field error, and
  warning in `src/i18n/apiMessages.ts` and both catalogs; leave rules the API
  owns, such as week boundaries and which meals can fill a slot, to the API.
- Manage client server state with React Query hooks in feature `queries.ts`
  files, using the shared query client and keys. Keep query data and request
  status out of local `useState`; reserve local state for UI interactions and
  unsaved form inputs. Keep mutation cache updates in hooks, including updating
  meals embedded in cached menus.
- Call query hooks in the screen or form that consumes the data, so inactive
  features do not fetch eagerly. Keep `App.tsx` focused on the shell and UI
  state; pass data and callbacks to display components through props. Wait for
  form reference data before initializing an edit draft, and test which requests
  happen on initial load, navigation, and opening a form.
- Destructure React Query hook results at the call site. Alias data, mutation
  functions, status, and errors clearly when using multiple hooks; select only
  the fields needed rather than using rest destructuring.
- Use React Hook Form for form values and client validation. Register native
  inputs, use `Controller` for custom controlled inputs, and use `useFieldArray`
  with its generated row IDs for dynamic ingredients. Nested form fields can
  use `FormProvider`/`useFormContext`; avoid mirroring their values in `useState`.
  Keep API mutations and cache synchronization in React Query hooks.
- Open dialogs through the generic `useDialog` API and `DialogProvider`;
  feature hooks such as `useMealDialog` supply feature content. Keep the native
  dialog shell, focus restoration, dismissal, and scroll locking in `DialogHost`.
  Use the instance-bound `close` supplied to dialog content for async completion,
  and keep form state and API hooks in the content. Cover keyboard/focus and
  replacement behavior when changing the shared dialog implementation.
- Import UI primitives directly from `@darthcharles/greda` and use Greda's Comal
  theme and semantic tokens. Prefer Greda's named utilities for colors, borders,
  spacing, corner radii, and typography whenever a token fits. Check the
  installed Greda token definitions before using an arbitrary value or a
  Tailwind default. Apply Greda's typography utilities directly to
  components, including `text-label` for labels, `text-body` for field values,
  and `text-caption` for supporting text. Reserve custom CSS for requirements
  that Greda's components and utilities cannot express.
  Keep illustration colors inside SVGs; discuss any additional UI colors with
  the user before adding them.
- Delegate shared Greda component bugs and reusable component requests to the
  user-level `greda-maintainer` agent, whose source repository is `../greda`
  relative to the Meal Planner repository root. Investigate the library before
  adding consumer overrides for its behavior. Give the agent reproduction
  details, installed package version, acceptance criteria, and explicit ownership
  of Greda files; keep Meal Planner changes with the client agent. If the custom
  agent is unavailable in the current session, use a sub-agent with the same
  role and repository instructions. Keep investigation-only tasks read-only.
- Preserve the mobile-first responsive behavior and existing visual language
  when modifying the client.

## Frontend coding practices

### Structure

- Give each component one job. Keep screens to data, state, and composition;
  move complex behavior into hooks and pure logic into tested modules.
- Share code when a second caller needs it, and move the first caller to it in
  the same change. Avoid options that only one caller uses.
- Derive values during render instead of storing them in state. Use effects only
  to synchronize with something outside React.
- Use semantic HTML: links navigate and buttons act. Do not nest interactive
  elements.

### Design system and layout

- Greda decides its components' size, spacing, radius, shadow, color, and
  typography. Do not override them with `className`; use it for layout, such as
  width, position, and wrapping. The one exception is the menu day card's
  `border-secondary`. Propose a missing size or variant in Greda.
- For the app's own elements, use Greda's tokens, such as `rounded-md`, instead
  of arbitrary values.
- Use design tokens, and confirm that a utility class exists. Unknown Tailwind
  classes fail silently.
- Let content and layout determine sizes. Measure what must be known instead of
  hard-coding it.
- Make visual hierarchy match content hierarchy.

### Behavior

- Labels say exactly what a control does.
- Show available data immediately and refresh it in the background.
- Handle loading, empty, error, and long-content states in both languages, from
  320px up.
- Preserve focus, scroll position, and user input across navigation.
- When rewriting a component, keep its existing behavior unless the task changes
  it. Report anything removed.

### Quality

- Check the result against the request, not against your own implementation.
- Test outcomes the user would notice. Text present in the DOM can still be
  clipped or covered, so assert layout when layout is the risk.
- Do not write a test or documentation that accepts a known defect.
- When a label, role, or behavior changes, update every test that relies on it.
- Keep each change focused, and state what was not verified, including layout
  that was not checked visually.

## Testing practices

- Test pure logic, such as parsing, formatting, sync rules, payload building,
  and message wording, with Vitest in `src/**/*.test.ts` next to the code. Every
  API code the client words needs a unit test for its message.
- Use the committed Playwright suite in `client/tests/` for client behavior
  checks. Extend its tests and fixtures instead of rebuilding temporary browser
  scripts each session.
- Add or update regression tests for changed user behavior: navigation, menus,
  search/filtering, meal forms, ingredients, validation, loading, and error states.
  Test observable outcomes and submitted API payloads rather than implementation
  details or exact Tailwind class strings.
- Reuse `client/tests/fixtures/app.ts` and `data.ts`: a stateful mock of the API
  seeded from `docs/fixtures/`, with `calls`, `override`, `hold`, and
  `cable.send` helpers. Change the mock with the contract rather than
  special-casing a test. Keep tests independent. Browser tests must not depend
  on a running Rails server, external fonts, or modify the development database.
- Prefer accessible role, label, and visible-text selectors. Use Playwright's
  waiting assertions and controlled responses for pending states; avoid arbitrary
  sleeps and fragile CSS selectors.
- Run functional behavior coverage once in the desktop Chromium project. Add
  `tag: "@responsive"` only to tests that assert layout, such as positions and
  sizes that depend on the viewport; these also run at mobile (320px) and
  tablet (800px). Behavior that merely happens on a phone stays untagged.
- Keep the full suite under two minutes. Write a flow test only for a workflow
  that is not already covered; screens a redesign will replace keep a single
  smoke test until the redesign writes theirs.
- Before adding a test, identify the distinct failure it catches. Extend a
  related flow when setup and behavior overlap; avoid testing Greda internals
  or exact theme values in this consumer suite.
- Inspect failure screenshots, traces, and error context before changing tests.
  Fix the cause rather than hiding failures with retries or weaker assertions.
  Once relevant checks pass, repeat them only when further changes or unresolved
  concerns justify it.
- Browser tests use mocked API responses and do not verify Rails integration.
  Keep backend coverage in the Rails suite and update fixtures when API contracts
  change. PWA installation/offline caching and other browser engines require
  separate verification; do not imply this suite covers them.

## Verification expectations

Follow the root `AGENTS.md` opt-in verification policy. During normal development,
review code and diffs and update tests without executing automated checks. Do not
start Playwright, browser automation, builds, type checks, linters, or verification
servers during active editing unless the user explicitly requests verification. Do not ask to run them
after each change; state that they were not run.

When asked to test without a broader scope, run the smallest relevant browser
test with `--workers=1 --project=desktop-chromium`. Run commands sequentially;
do not start background or watch runs. Other viewports and the full suite require
an explicit request for that scope, except for mandatory pre-commit verification.

Before committing client changes, run from `client/`. A commit request
authorizes these required checks; they must pass before committing:

```bash
npm run build
npm run test:unit
npx playwright test <spec files for the changed areas> --project=desktop-chromium --workers=1
```

Add the `mobile-chromium` and `tablet-chromium` projects when layout changed,
and `npx tsc -p tsconfig.tests.json` when browser tests or their configuration
changed. The full suite, `npm run test:browser -- --workers=1`, runs in CI and
when the user explicitly requests full verification.
Focused test requests do not authorize additional builds or type checks.
Do not repeat successful checks without a relevant new change, and do not treat
the end of an agent turn as final verification.

Playwright starts its own Vite server on port 4173, which runs beside a dev
server, and mocks its `/api` and `/cable` traffic. Its proxy points at port 4174,
where nothing listens, so an unmocked request fails. Keep port 4173 free; do not
start a separate test server or point tests at a shared development server.

For visual inspection, use `npm run test:browser:ui` for the interactive runner
and step snapshots. To watch live browser actions, use
`npm run test:browser -- --headed --workers=1 --project=desktop-chromium`.
Use `--debug` instead of `--headed` to pause and step through actions.

Client browser tests mock the API. Coordinate fixture updates with backend
contract changes and report Rails integration, PWA, and browser-engine coverage
limits explicitly. See `../docs/development/client.md` for the client structure and `../docs/guides/` for the current flows.
