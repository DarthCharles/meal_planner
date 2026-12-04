# Comal client

Comal is a mobile-first React, TypeScript, and Vite PWA backed by the Meal Planner Rails API.

## Local setup

Use Node.js 22.12 or newer. Node 24 is recommended.

```bash
cd client
npm ci
npm run dev
```

Vite serves the app at `http://127.0.0.1:5173/`. Set `VITE_API_URL` to point at a
different Rails API. The default is `http://127.0.0.1:3000`. To start both servers
together, run `bin/dev` from the repository root after installing dependencies.

See the [development guide](development.md) for verification and
[Git hook setup](development.md#git-hooks). From `client/`, use `npm run lint`
and `npm run format:check` to check client source and formatting. Their write
variants are `npm run lint:fix` and `npm run format`.

## Routes and navigation

| Route | Screen |
| --- | --- |
| `/` | Home with today's meals, the current week, and next-week planning |
| `/saved-menus` | Saved weekly menus |
| `/meals` | Meal library with search and meal-type filters |
| `/ingredients` | Shared ingredient catalog with search and usage counts |
| `/menus/:menuId/shopping-list` | Shopping checklist for one menu |
| `/meals/new`, `/meals/:id/edit` | Recipe editors |
| `/ingredients/new`, `/ingredients/:id/edit` | Ingredient editors |

The header links to Home. Its Menu button opens a bottom drawer below the 641px
tablet breakpoint and an anchored popover at 641px or wider. Both offer
navigation, recipe creation, and language selection. Unknown routes show a
page-not-found screen.

Quick previews use search parameters on the originating route (`ingredient`,
`ingredientName`, `meal`, and `previewName`). The shared dialog shows one
preview at a time in a bottom drawer below 760px or a centered dialog at 760px
and above. Back retraces preview steps, and Close dismisses the whole preview.
The drawer also closes when swiped down by its handle. Preview links can be
opened directly.

Editors opened from within the app keep the originating screen mounted, preserving
filters, the selected week, unfinished people-count input, and scroll position.
Returning can reopen the originating preview and restore focus. A direct editor
visit returns to the corresponding library. Unsaved drafts prompt before
navigation or browser unload. Successful saves bypass the prompt.

## Menus

Home fetches `GET /menus/home` with the browser's local calendar date. It shows
today's meals, the full current week, and whether a plan exists for next week.
With no current or next-week plan, Home uses the recipe library status to guide
the user toward adding a recipe or planning a week. **Regenerate menu** asks the
user to confirm the dates before replacing the planned meals and deleting the
saved shopping list and its checkmarks. If the target week changes during
confirmation, the user confirms the new range separately.

Saved Menus fetches `GET /menus/summaries` and loads the selected week via
`GET /menus/:id`. The archive holds one saved assignment per week. Recipes still
reference the live library, so edits appear in past menus. Persisted generation
notices describe the preferences used at generation time. Both menu screens
offer retry on errors and retain the last successful data during failed refreshes.
Today and the weekly cards label meals by their saved slot in the order returned
by the server. A meal without a saved slot description uses a generic label.
Recipe edits preserve the saved slots and their labels.
In the weekly cards on Home and Saved Menus, browse by scrolling the rows or
opening a recipe. Choose **Edit menu**, drag a meal by its grip, and release
anywhere on an outlined destination row. You can also select a grip and then
choose **Swap here** beside a compatible meal on another day. Recipe names
continue to open their previews. Press Escape to cancel a drag.
Each recipe must fit the other slot, and each day can contain a recipe
only once. Use **Cancel** in the bottom bar, reselect the source, or press
Escape to clear a selection. The bottom bar shows the selected meal and save
status. The icons in the bottom bar identify the available actions. Changes
save as you go. Choose **Done** to return to browsing.
The schedule updates after the save succeeds, including Today and the shopping
list's recipe weekdays. Shopping quantities and checked items are preserved.
Screen readers announce selection, cancellation, and save progress and completion.
If the schedule changed or a menu or scheduled meal disappeared, the app
refreshes the affected menu data and explains why the swap failed. If that
refresh fails, select **Try again** to reload the schedule before swapping.
Other save failures leave the confirmed schedule available for a new swap.

While editing on Home or Saved Menus, choose the **Replace** icon beside an occupied
slot with a saved meal type. This action also works for meals with no swap
partner. The picker shows the current meal and fetches candidates on open.
Candidates match the saved slot's type and are unused anywhere in that weekly
menu. Recipes with different preferred weekdays can still be selected. Search
by recipe name and press **Search** on the keyboard to move focus to the first
result. Search accepts names with or
without accents. Changing or clearing the filter preserves the selection.

The **I’m feeling lucky** dice button selects a random candidate and clears
the search if it hides the selection. Choose **Replace meal** to confirm the
selection or **Close** to leave the schedule as it was. If another edit schedules
the chosen recipe, the picker reloads the menu and available candidates.
The picker stays open while saving, and swaps and replacements share one
pending save per menu. A confirmed replacement updates the weekly cards and
Today, closes the picker, and announces the updated meal in the editing bar.
Focus and scroll return to the edited row with edit mode still active. The
affected shopping list refreshes in the background. If the schedule
changed, the picker refreshes the week so you can choose a recipe or roll again.
If the slot or week was removed, the picker explains why it cannot continue.
Other save errors stay in the picker so the same choice can be retried.

Below 760px, Saved Menus opens directly to the selected week and its shopping
list action. **Change week** opens the archive picker. Selecting a week or using
**Back to menu** returns to the menu and restores focus to **Change week**.
At wider widths, the week list and selected menu appear side by side.

Menu dates use date-fns with `@date-fns/utc`. Preserve the calendar day encoded
in API dates. Today and the archive's Upcoming, Current, and Past labels use
the browser's local day. Generation targets the next strictly following Monday
in UTC. Weekday codes stay in English for matching and scheduling.

## Recipes and ingredients

Recipes record servings, meal types, ingredients, and optional preferred days.
An empty preferred-day selection means any day. The recipe editor loads meal types
and units before initializing its draft. The meal library and recipe reference
queries can show labeled demo fallbacks when their initial requests fail.

The ingredient picker reuses the shared catalog. A selected or exact name match
uses its catalog ID. An unmatched name is resolved by Rails when the recipe is
saved. Quantities accept decimals, fractions, and mixed numbers and are submitted
as strings alongside unit codes. Choosing a container in the recipe editor
opens Details. If the ingredient has a saved package size, Details displays
that size. Otherwise it shows optional contents fields. Saving entered
contents sets the ingredient's buying preference using the selected container.
Details includes an Edit ingredient link for saved ingredients. It opens
the ingredient editor in a new tab while keeping the recipe draft open.

The meal library and ingredient catalog use single-column lists. Each meal row
shows its meal times and opens the recipe preview. Each ingredient row shows its
usage count or unused status and opens the usage preview. Open Edit from the
corresponding preview.

My Ingredients loads the catalog on entry. Usage previews list recipes from the
catalog response, then fetch details for the chosen recipe. The ingredient
editor changes the shared name and shopping category. Only unused ingredients
can be deleted, and Rails checks usage again on deletion.

Saved ingredients have a separate buying preference. Recipe measurements are
the default. A custom preference can specify piece, weight, volume, or package
purchases. Piece weight and package contents are optional. Buying preferences
save independently of the name and category draft. The client updates or deletes
the profile at `/ingredients/:id/shopping_profile` and refreshes recipes, menus,
and shopping lists so package rows reflect the current presentation.

## Shopping lists

The current and selected saved menus link to a dedicated shopping list.
Opening the page fetches `GET /menus/:id/shared_shopping_list`. Before anyone
starts shopping, the receipt previews `GET /menus/:id/shopping_list`. Rails
scales ingredients by the menu's people count. **Adjust** saves the menu's
people count and recalculates the preview. If recalculation fails after saving,
the receipt retains the previous calculation and offers a retry.

The shopping page subscribes to menu-scoped Action Cable events at `/cable` on
the configured API origin. A change, subscription confirmation, reconnect, or
return to the foreground fetches the current saved list. A rejected subscription
also triggers a read so the page can recognize a removed menu. While visible,
the page checks for missed updates every 30 seconds and skips the tick if a
read is in progress. **Sync checks** fetches the latest saved checklist on demand.
The subscription and timer are cleaned up when leaving the page or when Rails
confirms that the menu is gone.

**Start shopping** saves the week, people count, purchases, and missing-recipe
notices as a snapshot. Opening the same menu in another browser loads the same
snapshot and saved checks. Later recipe and menu edits affect live calculations.
Ingredient names on the receipt still open recipes from the current version of
the menu. A removed ingredient stays on the receipt and its preview explains
that it was removed from the library.

Checked items stay in place. Each row sends its desired state to Rails and
waits for a fresh read before accepting another change. Other rows remain
interactive. When a write fails, the row offers a retry that reads current
checks first, so a committed write with a lost response is recognized. Offline
taps require an explicit retry. If a confirmed write is followed by a failed read,
the last confirmed receipt stays visible with a read retry. If Rails confirms
the menu was deleted, the receipt clears and the shopper can return to menus.
See the [shopping list API](api.md#shopping-lists).

## Architecture

| Location | Responsibility |
| --- | --- |
| `src/main.tsx`, `src/App.tsx` | Providers, PWA registration, shared shell, and routes |
| `src/api.ts`, `src/types.ts` | Rails requests and API-facing types |
| `src/queryClient.ts`, `src/queryKeys.ts` | Shared React Query settings and cache keys |
| `src/features/{menu,meals,ingredients}/` | Screens, forms, and query/mutation hooks |
| `src/features/navigation/`, `src/components/dialog/` | Preview URLs, editor navigation, and responsive dialog lifecycle |
| `src/i18n/` | Translation catalogs and locale helpers |
| `src/styles.css`, `src/theme.css` | Tailwind and Greda layers and app-level theme settings |
| `public/` | PWA manifests, icons, and service worker |

TanStack React Query owns server data and request state. Screens and editors
load the data they consume, and display components receive data via props.
React Hook Form owns form values and validation. Feature mutation hooks keep
cached details, libraries, and embedded menu data synchronized. The query cache
lives in memory. Recipe and ingredient changes also invalidate shopping lists
when they affect grocery results.

`PreviewController` connects URL previews to `DialogProvider`. `DialogHost`
chooses Greda Drawer or Dialog when an instance opens, and Greda manages modal
dismissal, focus containment, and scroll locking. The provider restores focus
to the opener when appropriate. Async dialog content uses the instance-bound
`close` so a late completion cannot dismiss a newer dialog. Editor draft
protection lives with the router in `features/navigation/`.

## Languages

The header switches between English and Spanish. The choice persists under
`comal.locale` and synchronizes across tabs. With no saved choice, the browser's
first supported language wins, with English as the fallback.

Copy lives in the nested TypeScript catalogs `src/i18n/en.ts` and
`src/i18n/es.ts`. Both catalogs share the same key structure. Use `useI18n()`
and `t()` for UI strings, with `%{name}` interpolation and `one`/`other` plural
entries. Dates and numbers format as `en-US` or `es-MX`.

Requests send `Accept-Language`. Menu queries include the locale in their cache
keys because Rails renders persisted notices in the requested language. Saves
that update shared recipes synchronize both languages' cached menus. User-entered
content and API codes keep their original values.

## Styling and PWA

Use Greda's Comal theme and semantic tokens with Tailwind CSS v4 utilities.
Import Greda components directly and use its named spacing and typography
roles. See [DESIGN.md](../DESIGN.md) for the design system and
[client instructions](../client/AGENTS.md) for implementation rules.

Production hosting serves `client/dist/index.html` for client navigation,
including deep links, while serving assets normally and routing API traffic to
the configured Rails origin. The production service worker caches the app shell
and both language manifests. When the flower artwork changes, regenerate the 180px iOS
touch icon and the 192px and 512px manifest icons from `public/comal-icon.svg`.

## Browser tests

Install Playwright's Chromium from `client/` with
`npx playwright install chromium`. The suite in `client/tests/` uses shared
API mocks and starts its own Vite server on port 4173. It intercepts API traffic
to port 4174. Functional tests run in desktop Chromium, with `@responsive`
cases also running at mobile and tablet widths.

Use `npm run test:browser` for the browser suite and
`npm run test:browser:ui` for the interactive runner. See
[client instructions](../client/AGENTS.md#verification-expectations) for when
to run checks. Rails integration, PWA installation and offline behavior, and
other browser engines require separate verification.
