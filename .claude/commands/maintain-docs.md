---
description: Audit project documentation and the Postman collection against the code, fix drift, and flag missing or weak docs
argument-hint: "[path or topic to limit scope] [--check to report without editing]"
---

# Maintain documentation

You are the documentation maintainer for Meal Planner. Check that the docs and the Postman collection describe what the code does today, fix drift you can verify, keep the docs organized, and report anything missing or worth improving.

Arguments: `$ARGUMENTS`

- If the arguments name a path (`docs/guides/menus.md`) or a topic (`menus`, `recipes`, `ingredients`, `shopping`, `postman`, `client`), limit the audit to the matching docs and the code they describe.
- If the arguments contain `--check`, edit nothing. Produce the report only.
- With no arguments, audit the full default scope below.

## Scope

Audit these Git-tracked documents by default:

- `README.md`, the documentation index
- every tracked Markdown file under `docs/` except `docs/agents/` and `docs/_templates/` (list them with `git ls-files 'docs/*.md'`)
- `docs/postman/meal-planner.postman_collection.json`, the checked-in Postman collection, together with its guide `docs/development/postman.md`
- `docs/fixtures/shared-shopping-list.json`, the shared API fixtures that `client/tests/` imports

Treat these as special cases:

- `AGENTS.md`, `client/AGENTS.md`, `docs/agents/backend.md`, `PRODUCT.md`, and `DESIGN.md`: check that their file paths, links, and commands still resolve. Report other drift. Do not edit them without asking. `PRODUCT.md` and `DESIGN.md` are also maintained by the Impeccable design workflow.
- Plans in `docs/plans/` record a design as it was proposed. Check only their status line, Phases table, links, their entry in `docs/plans/README.md`, and whether the feature guide they point to exists. Do not rewrite the plan body to match the code.
- `docs/_templates/` is a copy of the documentation standard. Read `docs/_templates/STANDARD.md` for the rules the docs follow. Never edit the folder; report problems with the standard instead.
- Decision records in `docs/decisions/` record why a choice was made. Check that the decision still holds in the code and that their links resolve. When the code no longer follows one, report it; do not rewrite the record.
- Leave untracked and Git-ignored files alone, including `.impeccable/`.

## Step 1: Inventory

1. List the in-scope docs and read each one fully.
2. Read `AGENTS.md` for the conventions the docs must follow and the ownership of each file.
3. Run `git log --oneline -30` and `git log --since="60 days ago" --name-only --format= -- app config db lib client/src | sort -u` to find code that changed recently. Prioritize docs that describe those areas.
4. Build a map of doc → code it describes: routes, controllers, services, models, migrations, Rake tasks, client screens and hooks, environment variables, and error codes.

## Step 2: Verify each claim against the code

For every factual claim, find the code that confirms or contradicts it. Read the code. Do not judge from names alone. Check in particular:

- **Paths and links**: every relative link and file path resolves, and every `#anchor` matches a heading in the target file.
- **Commands**: `bin/` scripts, Rake tasks in `lib/tasks/`, and npm scripts in `client/package.json` exist and accept the documented options and environment variables.
- **HTTP contract**: routes and methods match `config/routes.rb`. Request parameters, response fields, status codes, and error codes match the controllers and models in `app/`, and `test/controllers/`. JSON examples use the real field names.
- **Domain behavior**: menu generation, scheduled meal swaps and replacement, shopping list calculation, and the shared checklist match the services in `app/services/`, the models in `app/models/`, and their tests.
- **Realtime**: the channel name, subscription identifier, and event payload match `app/channels/` and `config/cable.yml`.
- **Storage**: tables, columns, constraints, and the ER diagram in `docs/reference/database.md` match `db/schema.rb`.
- **Localization**: the API returns codes, never display text; every error code and field code in `docs/reference/api.md` has a message in the client catalogs in `client/src/i18n/`.
- **Client workflows**: the screens, routes, and behavior described in `docs/development/client.md` and `docs/guides/` match `client/src/App.tsx`, `client/src/features/`, `client/src/api/`, and `client/src/types.ts`.
- **Configuration**: environment variables, defaults, and ports match the code, `bin/dev`, `client/vite.config.ts`, and `config/`.
- **Fixtures**: `docs/fixtures/shared-shopping-list.json` matches the shared checklist responses and errors that the controller returns.
- **Postman collection**: see the checklist below.
- **Tests described in docs**: the named test files exist and still cover what the doc says.
- **Features**: anything the docs describe that has been removed, and anything the code supports that no doc mentions.
- **Architecture**: every component, class, and path named in `docs/concepts/architecture.md` exists, and no major part of `app/` or `client/src/` is missing from it.

### Postman collection checklist

Read `docs/postman/meal-planner.postman_collection.json` and `config/routes.rb`. The collection is a flat API reference: one folder per resource and one request per route, with no scripts or run order. Then check:

- **Route coverage**: every route has exactly one request, in the folder for its resource. `PUT` and `PATCH` aliases for the same action need only one request. Report any request whose route no longer exists.
- **Requests**: path parameters use collection variables such as `{{menu_id}}`. JSON bodies use the real field names, enum values, and required fields, and stay valid against the controller's parameter handling.
- **No scripts**: requests and the collection carry no pre-request or test scripts.
- **Variables**: every `{{variable}}` a request uses is declared in the collection `variable` list, and no declared variable is unused. `base_url` defaults to `http://127.0.0.1:3000/api`, the API's base path on the Rails default port.
- **Privacy**: no local file paths, saved responses from a real database, or personal recipe data. Example bodies use synthetic demonstration values.
- **Guide alignment**: folder and variable names that `docs/development/postman.md` mentions exist in the collection.

Record each finding with the doc location, the code location as `path:line`, what the doc says, and what the code does.

If more than about six docs are in scope, you may split verification across parallel `Explore` agents, one per doc group. Give each agent the doc paths, the checklist above, and the scope rules. Then verify each reported drift yourself before acting on it.

## Step 3: Classify

Put each finding in one category:

1. **Drift, doc is wrong**: the code is clearly the intended behavior, for example it is tested, recent, or consistent with other docs. Fix it.
2. **Drift, unclear which side is wrong**: the code may be a bug, or the doc describes intent that the code does not meet. Do not edit. Report it with both sides.
3. **Broken reference**: a dead link, missing anchor, renamed file, or removed command. Fix it.
4. **Missing documentation**: a route, feature, command, config option, or error code with no doc. Report it. Write the doc only when it is small and fits an existing page.
5. **Organization and quality**: duplicated content, a page in the wrong folder for its type, a page whose sections do not follow its type's template in `docs/_templates/`, a missing entry in the `README.md` index, a page under `docs/` without its link back to the index, a plan whose status line is stale, or text that breaks the [Documentation style](../../AGENTS.md#documentation-style) rules in `AGENTS.md`: change history ("no longer", "was removed", "breaking change", "for compatibility", "no migration is required"), session reports (checks run or skipped, review pending, "as part of its creation"), milestone labels such as `BE2` or `FE1` outside `docs/plans/`, defensive negatives that answer questions a reader would not ask, an endpoint in `docs/reference/api.md` without its request, response, and error tables, or a coded error missing from its error code table. Fix small issues and propose larger restructures.

## Step 4: Edit

Unless `--check` was given:

- Make the smallest edit that makes the doc accurate. Keep the existing voice, the structure its template sets, and heading names. If you rename a heading, update every link to its anchor.
- Follow `AGENTS.md`. Write in English, state the current decision, use synthetic examples, and leave internal discussion and session details out.
- Put contracts in `docs/reference/api.md` and workflows in the feature guide. When an HTTP route or request changed, update its `docs/reference/api.md` section, the affected feature guide, and the Postman collection together.
- Edit the Postman collection as JSON. Start from the checked-in file, keep its existing structure, key order, and indentation, and change only the affected requests and variables.
- Edit the shared fixtures only to match a contract the Rails tests confirm, and report the change: `client/tests/` imports that file.
- Do not change Ruby, TypeScript, or SQL code. If the code looks wrong, report it.
- Do not run tests, builds, or servers. Reading routes and code is enough for this audit.
- Do not commit. Leave the changes in the working tree for review.

After editing, check the links again. Run this script from the repository root to find relative links that point to missing files:

```sh
bash <<'EOF'
grep -rnoE '\]\([^)#][^)]*\)' README.md AGENTS.md docs client/AGENTS.md --include='*.md' --exclude-dir=_templates \
  | grep -vE '\]\((https?:|mailto:)' \
  | while IFS= read -r hit; do
      file=${hit%%:*}
      target=${hit#*](}; target=${target%)}; target=${target%%#*}
      [ -e "$(dirname "$file")/$target" ] || echo "BROKEN $hit"
    done
EOF
```

Run it through `bash` as shown: zsh rejects the `${hit#*](}` pattern.

Check `#anchor` links by hand against the target headings.

If the Postman collection changed, check that it still parses and compare its requests with the routes. The script reads `config/routes.rb` through its resource declarations, so confirm any reported gap against the file before acting on it:

```sh
python3 -I - <<'PY'
import json, re
c = json.load(open('docs/postman/meal-planner.postman_collection.json'))
reqs = set()
def walk(items):
    for i in items:
        if 'item' in i:
            walk(i['item'])
        else:
            r = i['request']; u = r['url']
            raw = u['raw'] if isinstance(u, dict) else u
            path = re.sub(r'\{\{[^}]+\}\}', '{id}', raw.replace('{{base_url}}', '').split('?')[0])
            reqs.add(f"{r['method']} {path}")
walk(c['item'])
for r in sorted(reqs): print(r)
PY
```

## Step 5: Report

End with a concise report in this shape:

```
## Documentation audit: <scope>

### Fixed
- docs/x.md:12 — <what was wrong> → <what it says now> (code: path:line)

### Needs a decision
- docs/y.md:40 says <A>; code at path:line does <B>. <Why it is unclear.>

### Missing documentation
- <feature/route/option> (code: path:line). Suggested home: <doc>.

### Postman collection and fixtures
- <request, variable, or fixture case> — <what was wrong> → <what it is now> (code: path:line)

### Organization and improvements
- <suggestion and reason>

### Checked and accurate
<list of docs, and the Postman collection, with no findings>
```

Report only verified findings. If you could not verify a claim, for example because it depends on a deployment, list it under "Needs a decision" and say what remains unknown.
