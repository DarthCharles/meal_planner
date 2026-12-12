# Plan template

[Project documentation](../../README.md)

Every plan in `docs/plans/` follows this structure, so a reader can find what
was planned, what was decided, and what landed without knowing the history.
Copy the skeleton at the end of this page for a new plan, and list it in the
[plan index](README.md).

## Naming

A plan's file name is `<kind>-<subject>.md`, in lowercase kebab case. The
kind says what sort of work it is:

| Kind | For |
| --- | --- |
| `feature` | A new or changed user workflow, across any areas |
| `redesign` | A new design for existing screens, without new behavior in the API |
| `refactor` | Restructuring code without a new workflow |
| `migration` | Moving one side to a new contract, tool, or dependency |
| `tooling` | Generators, CI, test infrastructure, and developer workflow |
| `infra` | Hosting, databases, and deployment |

The subject names what changes, not how: `feature-shared-shopping-list`,
`infra-postgresql-production`.

Open plans (proposed, approved, in progress) live at the top of
`docs/plans/`. When a plan becomes `done`, `shelved`, or `superseded`, move it
to `docs/plans/archive/` under the same name, move its row to the Archive
table of the [plan index](README.md), and fix the links to and from it. A
program moves as a whole folder once every part is closed. A listing of
`docs/plans/` therefore shows only work that is still open.

A program of related plans is a folder named the same way, such as
`redesign-v2-screens/`. Its `00-overview.md` owns the order of work, the
decisions shared by every part, and the program's phases. Each part is named
for its subject alone (`meals.md`) and follows this template.

## Status

The status line is one line, with one of these words:

| Status | Meaning |
| --- | --- |
| `proposed` | Written and not yet agreed |
| `approved` | Agreed; no phase has started |
| `in progress` | At least one phase has started or landed |
| `done` | Every phase is done or dropped; the plan moves to `archive/` |
| `shelved` | Stopped without being done; the Log says why; the plan moves to `archive/` |
| `superseded by <plan>` | Replaced by another plan before or during the work; the plan moves to `archive/` |

Follow it with `· Updated <date>`. Progress belongs in the Phases table and
history in the Log, never in the status line.

A plan that is done keeps its design text as a record of what was planned.
Its header gets the line *This plan records the design as proposed. The Log
lists where the shipped work differs.* and its **Current behavior** row points
to the guides and reference pages that describe the system now.

## Identifiers

- **Prefix.** Each plan has a prefix of one to three capital letters,
  registered in the [plan index](README.md) so no two plans share one.
- **Phases** are `<prefix><n>`: `AU1`, `AU2`. Number 0 is reserved for
  deciding, spiking, or preparing. The ID never carries the owner; the Owner
  column does.
- **Decisions** are `D<n>` and **open questions** `Q<n>`, numbered within the
  plan. Another plan cites them with the plan's name: "backend refactor D20".
- IDs are never reused or renumbered once a phase has started, because commit
  messages and other plans cite them.

## Sections

In this order. Sections marked optional are left out when empty.

1. **Header.** The title `# Plan: <Name>`, the documentation link, the status
   line, and the facts table (kind, areas, prefix, dependencies, current
   behavior).
2. **Goal.** What changes for the people using the product, and why. A
   numbered workflow fits here.
3. **Scope.** What the plan covers and what it leaves out.
4. **Acceptance criteria** (optional). Criteria that cover the whole plan
   rather than one phase.
5. **Decisions.** A table of `D<n>` rows. A decision that needs more than a
   cell gets its own `### D<n>. Topic` subsection below the table.
   **Open questions** follow as a list of `Q<n>` items, each naming the phase
   it must be answered before. An answered question becomes a decision.
6. **Design** sections. As many `##` sections as the plan needs, each named
   for what it covers: Problems, Model, Rules, API contract, Composition,
   States, Errors.
7. **Phases.** A table of every phase, then one `###` section per phase.
8. **Log.** Dated entries, oldest first: spike results, changes to the plan,
   places where the shipped work differs from the design, and checks that
   were dropped.

Phase statuses are `planned`, `in progress`, `done`, `dropped`, and
`superseded`.

A phase section lists the work and ends with **Done when**. Notes recorded
while implementing go under **Implementation notes** in the same section.
Verification refers to the pre-commit checks in `AGENTS.md`, and lists only
what the plan needs beyond them, such as validating against a running server
or a deployed check.

When the shipped work differs from a design section, add a Log entry and mark
that section *Superseded: see the Log, <date>.* so its text is never silently
out of date.

When a plan is done, each decision a future reader would question becomes a
[decision record](../decisions/README.md) that cites the plan's `D<n>`.

Ideas that are not scheduled go in [ideas.md](ideas.md), not inside a plan.

## Skeleton

```markdown
# Plan: <Name>

[Project documentation](../../README.md)
<!-- In archive/ or a program folder, the link is ../../../README.md -->

**Status: proposed** · Updated <date>

| | |
| --- | --- |
| Kind | feature |
| Areas | <areas from AGENTS.md> |
| Prefix | XX |
| Depends on | <plan> <phase>, or none |
| Current behavior | <guide links>, once the work lands |

## Goal

## Scope

**In:**

**Out:**

## Decisions

| ID | Topic | Decision |
| --- | --- | --- |
| D1 | | |

### Open questions

- **Q1.** <question> Answer before XX1.

## <Design section>

## Phases

| ID | Delivers | Owner | Needs | Status | Commits |
| --- | --- | --- | --- | --- | --- |
| XX1 | | <owner> | | planned | |

### XX1. <Title>

**Done when**

## Log

- <date>: Plan written.
```

Owners are the areas named in `AGENTS.md`, such as `backend` and `client`,
plus `coordinator` (contract and integration checks) and `user` (work done by
hand outside the code).
