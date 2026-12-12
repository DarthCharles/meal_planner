# Documentation standard

[Docs standard](https://github.com/DarthCharles/docs-standard)

This standard defines where documentation lives in a repository, what each
kind of page contains, and how it is written. Every repository that adopts it
has the same layout, so a reader who knows one project knows where to look in
the next.

## Layout

```
README.md                  what the project is, quick start, reading order, index
AGENTS.md                  rules for coding agents; CLAUDE.md points here
PRODUCT.md                 optional: who the product is for and what it does
DESIGN.md                  optional: visual decisions, for projects with a UI
docs/
  development/
    setup.md               install, run, test, deploy
    <area>.md              one guide per codebase area, such as client.md
  concepts/
    architecture.md        the parts of the system and how they connect
    <topic>.md             explanations of one mechanism in depth
  guides/
    <workflow>.md          one page per user workflow
  reference/
    api.md                 request and response contracts, or api/<resource>.md
    database.md            schema
    configuration.md       environment variables and settings
  decisions/
    README.md              decision index
    NNNN-<title>.md        one record per decision
  plans/
    README.md              plan index and prefix registry
    TEMPLATE.md            plan rules and skeleton
    ideas.md               ideas that have no plan yet
    <kind>-<subject>.md    one open plan
    <kind>-<subject>/      a program: 00-overview.md and one page per part
    archive/               plans that are done, shelved, or superseded
  agents/
    <area>.md              agent instructions for an area without its own folder
  _templates/              copies of this standard's templates
  assets/                  images and other files that pages embed
```

Folders that hold data rather than prose, such as test fixtures or API client
collections, sit under `docs/` beside `assets/` and are named for their
contents.

Each codebase area, such as a client or a backend, has two pages:

- An **area guide** in `docs/development/<area>.md`, for anyone working on
  the code: its commands, source layout, the patterns every change follows,
  and its tests.
- **Agent instructions**, for coding agents: which files the agent owns, how
  it extends the patterns, and when it runs checks. They link to the area
  guide for the patterns and never repeat them.

Agent instructions live in an `AGENTS.md` inside the area's own folder, such
as `client/AGENTS.md`. An area spread over several top-level folders, such as
a Rails backend, keeps its instructions in `docs/agents/<area>.md`, linked
from the root `AGENTS.md`. Agent instructions follow no page template.

### Required and optional pages

Every repository has `README.md`, `AGENTS.md`, `docs/development/setup.md`,
and `docs/concepts/architecture.md`. Every other folder and page exists only
when the project needs it: a command-line tool has no `guides/` if it has no
user workflows, and a project without a database has no `database.md`.

### Folder decides type

A page's folder decides its type, and its type decides its
[template](#page-types). A page that does not fit its folder's type belongs in
another folder, or is two pages.

| Folder | Type | Reader question |
|---|---|---|
| `development/` | Setup, area guide | How do I work on this code? |
| `concepts/` | Architecture, concept | How does this work, and why? |
| `guides/` | Guide | What can a user do, and what happens? |
| `reference/` | API, database, configuration | What exactly is the contract? |
| `decisions/` | Decision | Why was it built this way? |
| `plans/` | Plan | What are we building next, and how? |
| `agents/` | Agent instructions | How does an agent work in this area? |

### Naming

- File and folder names use lowercase kebab-case: `shopping-lists.md`.
- Guides are named for the area of the workflows they cover, as a plural
  noun: `menus.md`, `shopping-lists.md`.
- Decision records are numbered in order with four digits and never
  renumbered: `0003-use-sqlite.md`.
- Plans are named `<kind>-<subject>.md`, as the
  [plan template](plans-template.md#naming) defines.
- A page's H1 matches its entry in the README index.

## README

The repository `README.md` is the documentation index. It has these parts,
in order:

1. An H1 with the project name, then one paragraph: what the project is, who
   it is for, and its main technologies.
2. **Quick start**: the shortest path to a running project, linking to
   `docs/development/setup.md` for the full steps.
3. **Reading order**: the pages a new contributor reads first, in order:
   setup, architecture, then the area guide and feature guides for the part
   they will work on.
4. The index, with one section per folder that exists, in this order:
   Development, Concepts, Guides, Reference, Decisions. Each entry links a
   page and says in one sentence what it covers. Plans are listed in
   `docs/plans/README.md`, not here.

Every page under `docs/` is listed in the index or in its folder's
`README.md`. The Development section also lists every agent-instructions
file: the root `AGENTS.md`, each area's `AGENTS.md`, and each page in
`docs/agents/`, and Reading order names the one for each area.

## Page types

Each type has a template in this folder. Every page, whatever
its type, starts the same way:

```markdown
# <Title>

[Project documentation](../../README.md)

<One or two sentences: what this page covers and who it is for.>
```

Section headings follow the template's order. A template section that does
not apply to a page is left out; sections are not added between them, except
as `###` subsections of a template section.

| Type | Template | Sections |
|---|---|---|
| Setup | [setup.md](setup.md) | Requirements, Install, Run, Test, Deploy |
| Area guide | [area-guide.md](area-guide.md) | Commands, Source layout, Patterns, Tests |
| Architecture | [architecture.md](architecture.md) | Overview, Components, Data flow, Constraints |
| Concept | [concept.md](concept.md) | The problem, The model, How it works, Extending it |
| Guide | [guide.md](guide.md) | Concepts, one section per task, Related |
| API | [api.md](api.md) | Conventions, Error codes, then per resource: object, routes, operations |
| Database | [database.md](database.md) | Diagram, Conventions, then per table: purpose, columns, constraints, relations; Deleting records |
| Configuration | [configuration.md](configuration.md) | one table per group of settings |
| Decision | [decision.md](decision.md) | Status, Context, Decision, Consequences |
| Plan | [plans-template.md](plans-template.md) | Header, Goal, Scope, Acceptance criteria, Decisions, Design, Phases, Log |

The README and the indexes have templates too:
[readme.md](readme.md), [decisions-index.md](decisions-index.md),
[plans-index.md](plans-index.md), and [ideas.md](ideas.md).

### Setup and area guides

`setup.md` gets the whole system running: what to install, how to start
every part together, an overview of the tests and CI, and how to deploy. It
links to the area guides instead of covering one area in depth. Anything
that only one area needs, such as its database backups, code generators, or
test layout, belongs in that area's guide.

### Guides

A guide describes what a user can do in one area of the product and what the
system does in response. Each task is a `##` section named as a verb phrase,
such as "Plan next week" or "Merge ingredients". Failures and edge cases are
`###` subsections of the task they belong to. Guides link to the reference
pages for contracts instead of repeating them.

### Concepts and architecture

`architecture.md` is the first page a new contributor reads after setup. It
names every major part of the system, says where its code lives, and shows
how requests and data move between parts. A concept page explains one
mechanism in depth, for a reader who needs to change it.

### Reference

Reference pages state contracts exactly and are organized for lookup, not
reading in order. An API page documents each endpoint with its method and
path, request fields, a response example, and its errors, in tables. The
page-wide section is named Error codes, so a resource can have its own Errors
subsection without a clashing anchor. When
`api.md` covers more resources than a reader can scan comfortably, it splits
into `reference/api/<resource>.md` pages, with `reference/api/README.md`
holding the conventions and error codes.

### Decisions and plans

A plan is the working design for something being built. A decision record
keeps, in a few lines, why the project chose one approach over others; it
outlives the plan.

Plans follow their own rules, which live in one place: the
[plan template](plans-template.md), copied to
`docs/plans/TEMPLATE.md`. It defines kind-first file names, programs, the
archive, status values, phase and decision IDs, and the section order. A plan
keeps its own `D<n>` decisions while the work runs; when it is done, each
decision a future reader would question becomes a decision record.

A repository either tracks `docs/plans/` in Git or ignores it, and says which
in `AGENTS.md`. Tracked pages do not link to ignored plans.

Decisions carry a status line: `**Status: accepted.**` or
`**Status: superseded by [NNNN](NNNN-title.md).**`, which links the record
that replaces it. A superseded record keeps its text.

## Writing

Documentation describes what the system does now, for a reader who was not
part of the conversation that produced it.

- Describe current behavior in the present tense. Leave out how it used to
  work, what was removed or renamed, and whether a change was breaking; Git
  history and commit messages record that. Decisions and plans are the
  exception: they record reasoning at a point in time.
- Leave out session reports: which checks ran, what remains to review, or
  what a fixture was tested against.
- Use names a new reader can find in the code or the docs. Milestone labels
  belong only in plans.
- State what the system does. Add a negative statement only when a reader
  would otherwise reasonably expect the opposite.
- Keep one home for each fact, and link instead of repeating. Reference pages
  own contracts, guides own workflows, area guides own code structure, and
  `database.md` owns the schema.
- Describe structure and rules; link to the code for details that change
  often, such as lists of components or files.
- Verify every statement against the code before writing it.

### Formatting

- One H1 per page. Headings do not skip levels.
- Use tables for fields, routes, errors, columns, and settings.
- Give every code block a language.
- Link other pages with relative paths. Link a section with its heading
  anchor.

## Adopting the standard

1. Run `bin/sync <repository>` from the
   [standard's repository](https://github.com/DarthCharles/docs-standard).
   It copies this folder, `STANDARD.md` included, to `docs/_templates/`, and
   `bin-docs` to `bin/docs`, the command that serves the docs locally. Both
   copies are never edited in the repository; run `bin/sync` again to update
   them.
2. Create the required pages from their templates: `README.md`,
   `docs/development/setup.md`, and `docs/concepts/architecture.md`. Mention
   `bin/docs` in the setup page.
3. If the repository has plans, copy `plans-template.md` to
   `docs/plans/TEMPLATE.md`, `plans-index.md` to `docs/plans/README.md`, and
   `ideas.md` to `docs/plans/ideas.md`.
4. Move existing pages into the folder for their type, and restructure each
   to its template. Split each area's agent instructions from its area guide,
   and move area-only sections out of `setup.md`.
5. Update every link to a moved page, and rebuild the README index.
6. In `AGENTS.md`, link `docs/_templates/STANDARD.md` and list only the
   project's own rules: which reference page owns which contract, whether
   `docs/plans/` is tracked, the areas that own plan phases, and
   project-specific files such as API client collections.
