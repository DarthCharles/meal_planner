# AGENTS.md

## Project overview

Meal Planner is a Rails 8.1 API with a PostgreSQL database and a React/TypeScript/Vite
responsive PWA in `client/`. The application manages meals, meal types, days,
and generated weekly menus.

The API authenticates requests with a session cookie that Rails sets after an
Auth0 sign-in. Each user’s data is scoped to their household, and reference
catalogs stay shared. Introduce ownership or authorization rules only when the
task explicitly requires them.

## Agent responsibilities

- Before backend work, read [backend instructions](docs/agents/backend.md).
  Rails work includes `app/`, `config/`, `db/`, `lib/`, `test/`, root Rails
  entry points, dependencies, and backend CI/setup files.
- Before client work, read [client instructions](client/AGENTS.md), even when
  starting from the repository root. The client agent owns `client/` and
  `docs/development/client.md`. Feature guides under `docs/guides/`, pages in
  `docs/concepts/`, and decision records in `docs/decisions/` are shared: the
  agent whose change affects one updates it, and the coordinating agent assigns
  them when both sides change.
- For work spanning both sides, the coordinating agent defines the API contract
  and acceptance criteria, assigns backend and client work to their respective
  agents when delegating, and verifies the combined result. Give each agent
  explicit file ownership; coordinate shared documentation and configuration
  changes so agents do not edit the same files concurrently.
- Agree on request/response shapes, errors, date semantics, and reference data
  before implementing dependent changes. Backend changes belong with Rails
  tests; update client types, API calls, and mocked fixtures to match the final
  contract. Passing mocked browser tests does not establish Rails integration.
- Use resources carefully. Batch related changes before running checks, and
  rerun only the checks a change can affect. Do not reread files or logs already
  read. Take only the screenshots needed to judge a change. The coordinating
  agent holds new requests while a worker runs pre-commit checks and sends them
  together afterward. Start a fresh session when the context grows long.
- Single-area tasks can be completed by the responsible agent without launching
  another agent. These files define working roles and instructions; they do not
  launch agent processes or configure persistent agent instances.

## Repository layout

- `app/`: Rails models, controllers, services, serializers (`serializers/`),
  request forms (`forms/`), `ApplicationError` (`errors/`), and the
  shopping list channel (`channels/`).
- `config/routes.rb`: API routes.
- `db/migrate/`: database migrations. Ruby catalogs serve fixed codes and the
  recipes in `db/cookbook.yml`. The `ingredients:load` task loads listed
  ingredients from `db/foods.csv`. `db/seeds.rb` seeds nothing.
- `test/`: Rails unit, controller, service, and channel tests.
- `lib/tasks/`: custom Rake tasks, including menu generation.
- `client/src/`: React screens, API client, TypeScript types, and styles.
- `client/src/api/types/`: response types generated from `app/serializers/`
  (see [Generated client types](docs/development/backend.md#generated-client-types));
  regenerate them, never edit by hand.
- `client/tests/`: Playwright browser tests and shared API fixtures.
- `client/playwright.config.ts`: browser projects and test server configuration.
- `docs/`: laid out by the [documentation standard](docs/_templates/STANDARD.md):
  setup, backend, client, and Postman guides in `docs/development/`; architecture and
  menu generation in `docs/concepts/`; workflow guides in `docs/guides/`; the
  API and database references in `docs/reference/`; decision records in
  `docs/decisions/`; implementation plans in `docs/plans/`; backend agent
  instructions in `docs/agents/`; the Postman collection in `docs/postman/`;
  shared API fixtures in `docs/fixtures/`.

## Shared development guidelines

- Use English for identifiers, variables, comments, log messages, and other
  code-facing text.
- Use Greda as the design system for client UI. Build with its primitives and
  apply its semantic tokens and typography roles directly to components. See
  [DESIGN.md](DESIGN.md) and the [client instructions](client/AGENTS.md).
- Update the relevant file under `docs/` when changing routes, data models,
  or setup, or when adding or changing a workflow. Routine styling
  tweaks and behavior-preserving refactors require no documentation update.
  When a route or request changes, update its `docs/reference/api.md` section, the
  affected feature guide, and the Postman collection together.
- Write documentation following [Documentation style](#documentation-style):
  put each page in the folder for its type, start it from that type's template
  in `docs/_templates/`, and list it in the [documentation index](README.md).
- Put a new feature's design in `docs/plans/`, following
  `docs/plans/TEMPLATE.md`: name it `<kind>-<subject>.md` (such as
  `feature-shared-shopping-list.md`), take an unused phase prefix, and list it
  in `docs/plans/README.md` rather than the documentation index. Its status
  line is one of `proposed`, `approved`, `in progress`, `done`, `shelved`, or
  `superseded by <plan>`. When work lands, record the commits in the plan's
  Phases table and Log. When the plan closes, point it to the feature guide
  that now describes the behavior, record any decision a future reader would
  question in `docs/decisions/`, and move the plan to `docs/plans/archive/`.
  `docs/plans/` is ignored by Git, so tracked pages never link to a plan.
- Do not commit secrets, local `.env` files, generated `client/dist/` output,
  `node_modules/`, or generated Playwright reports and test results.

To run both development servers after installing their dependencies, use
`bin/dev` from the repository root. Runtime requirements, area-specific commands,
and implementation rules live in the backend and client instructions above.

## Making changes

Prefer the right fix over the smallest diff. Git makes code changes
reversible, so breaking code while improving it is acceptable.

- Fix the cause. Change or rewrite existing code instead of adding a wrapper,
  flag, override, or second version beside it.
- When a component's structure is the problem, replace it.
- When replacing something, update every caller and delete the old version in
  the same change. Leave no fallbacks, compatibility code, or unused props.
- Update tests that assert replaced behavior. Do not keep bad code to satisfy
  them, and do not weaken a test to hide a failure.
- Change or delete any code the task touches without asking. Ask before
  reversing a user decision or changing a shared contract or dependency that
  the task does not cover.
- Before finishing, reread the diff. Where changing or deleting existing code
  would be simpler than what was added, do that instead.

This freedom covers code only. Do not discard uncommitted work you did not
make. The hosted database holds the real recipes:
[back it up](docs/development/setup.md#back-up-the-hosted-database) before a
migration or bulk edit there. Run `bin/rails db:backup` before resetting or
bulk-editing the development database.

## Documentation style

Documentation follows the [documentation standard](docs/_templates/STANDARD.md):
its layout, page types, templates, and writing rules. `docs/_templates/` and
`bin/docs` are copies from the standard's repository and are not edited here;
its `bin/sync` updates them. These rules are
specific to Meal Planner:

- Keep one home for each fact. `docs/reference/api.md` owns request and
  response contracts and the rules that determine response values; guides in
  `docs/guides/` own user workflows; `docs/development/client.md` owns client
  structure; `docs/reference/database.md` owns the schema. Link instead of
  repeating.
- In `docs/reference/api.md`, document each endpoint with its method and path,
  request fields, a response example, and its errors in tables. Add new coded
  errors to the [error code table](docs/reference/api.md#error-codes).
- `docs/plans/` is local and ignored by Git; its rules are in
  `docs/plans/TEMPLATE.md`.
- `docs/agents/backend.md` holds the backend agent's instructions, because the
  backend spans several top-level folders.

## Verification expectations

- During active editing, automated verification is opt-in because local runs slow down the user's
  computer. Do not run tests, browser automation, builds, type checks, linters,
  or verification servers unless the user explicitly requests verification.
  Making a change or finishing an agent turn does not authorize these commands.
- Before committing, the pre-commit checks for the areas being committed must
  pass. A request to commit authorizes these required checks; do not ask for
  separate permission. Do not commit if required checks fail or cannot run.
  This is the exception to the active-editing opt-in rule.
- During normal development, review the code and diff and update relevant tests
  without executing them. Report that automated checks were not run; do not ask
  for permission to run them after each change.
- When the user requests tests without specifying scope, run only the smallest
  relevant check. Use one worker and one browser project for Playwright (desktop
  by default). Run verification commands sequentially, without background runs
  or watch mode. Run broader checks only when explicitly requested or required
  before committing.
- Backend pre-commit checks are `bundle exec rails test` from the repository
  root. Client pre-commit checks, from `client/`, are `npm run build`,
  `npm run test:unit`, and the Playwright spec files covering the changed
  client areas with `--project=desktop-chromium --workers=1`, adding the
  responsive projects when layout changed; add `npx tsc -p tsconfig.tests.json`
  when browser tests or their configuration changed. Backend-only commits run
  no browser tests.
- The full browser suite, `npm run test:browser -- --workers=1`, runs in CI and
  on an explicit request for a full run.
- Work spanning both sides runs both sets of checks.
  Validate actual Rails integration separately when the change requires it;
  browser mocks alone do not cover it.
- Documentation-only edits do not trigger checks during active editing; the
  pre-commit requirement still applies, using the suites for the documented areas.

Report the commands run, results, and material coverage limits. If a command
cannot run because a required runtime, dependency, browser, or permission is
unavailable, explain the limitation and list the checks completed. Do not claim
CI passed based only on a local run.

## Documentation references

The root `README.md` is the documentation index, grouped like `docs/`:
Development, Concepts, Guides, Reference, and Decisions. A new contributor
reads [Setup](docs/development/setup.md) and then
[Architecture](docs/concepts/architecture.md).

Run `/maintain-docs` to audit the documentation and the Postman collection
against the code. `bin/docs` serves these docs as a local website; see
[Browse the docs](docs/development/setup.md#browse-the-docs).
