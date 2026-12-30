# Client guide

[Project documentation](../../README.md)

Comal is the Meal Planner client: a React, TypeScript, and Vite progressive web
app in `client/`. It is laid out for phones first and widens for tablets and
desktops. This guide covers how the client is built; the
[guides](../../README.md#guides) describe what each screen does.

- [Commands](#commands)
- [Source layout](#source-layout)
- [Patterns](#patterns)
- [Tests](#tests)

## Commands

Run from `client/` after `npm install`:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite at `http://127.0.0.1:5173/` |
| `npm run build` | Type-check with `tsc -b` and build into `dist/` |
| `npm run preview` | Serve the built `dist/` |
| `npm run lint`, `npm run lint:fix` | ESLint, failing on warnings |
| `npm run format:check`, `npm run format` | Prettier |
| `npm run test:unit` | Vitest unit tests |
| `npm run test:browser` | Playwright browser tests |
| `npm run test:browser:ui` | Playwright's interactive runner |
| `npx tsc -p tsconfig.tests.json` | Type-check the browser tests |

The client needs no environment variables. It calls the API at `/api` and
opens the Cable socket at `/cable`, both on its own origin, and the dev and
preview servers pass them to Rails at `http://127.0.0.1:3000` with their paths
unchanged. Open the client at `http://127.0.0.1:5173`, not `localhost`:
Rails accepts changes only from its
[configured origin](../reference/api.md#origin). `bin/dev` sets that origin and
the address Vite proxies to, and `bin/dev --lan` serves Vite over HTTPS for
[phone development](setup.md#open-the-app-on-a-phone).

[AGENTS.md](../../AGENTS.md#verification-expectations) says when to run checks.

## Source layout

| Location | Contents |
| --- | --- |
| `src/main.tsx` | Providers and service worker registration |
| `src/App.tsx` | Shell and routes |
| `src/auth/` | The account query, sign-in and no-access screens, and sign-out across tabs |
| `src/api/` | Every HTTP request to the API: one module per domain (`meals.ts`, `menus.ts`, `shoppingList.ts`, `realtime.ts`, and so on), the transport in `client.ts`, the session state in `session.ts`, and the errors it throws in `errors.ts`; import from `src/api` |
| `src/api/types/` | Response types generated from the API's serializers, imported as `@api/types`; see [Generated client types](backend.md#generated-client-types) |
| `src/ingredientNames.ts`, `src/ingredientSearch.ts` | The name shown and its order in the current language, and search over names and synonyms |
| `src/types.ts` | Request payloads, form values, and the warning and checklist event shapes the generator does not cover |
| `src/queryClient.ts`, `src/queryKeys.ts` | React Query client and cache keys |
| `src/features/menu/` | Home, the Saved Menus list, individual week pages, menu editing, and shopping lists |
| `src/features/cookbook/` | The first-week onboarding, cookbook selection and previews, and copy mutation |
| `src/features/meals/` | My Meals, recipe previews, and the recipe form |
| `src/features/ingredients/` | My Ingredients, the ingredient sheet with the buying form, and the editor for the household's own ingredients. `buying.ts` converts between the form and the API. |
| `src/features/navigation/` | Previews, editor pages, and unsaved-change prompts |
| `src/features/settings/` | Household details, people count, members, and account deletion |
| `src/hooks/` | Shared React hooks, such as `useMediaQuery` |
| `src/components/` | Shared components, including the dialog system in `components/dialog/` |
| `src/i18n/` | Translations, locale helpers, and `apiMessages.ts`, which words API error codes, field errors, and warnings |
| `src/demoData.ts` | Meal types and units the recipe form falls back to when the API cannot load them |
| `src/styles.css` | Tailwind and Greda setup |
| `public/` | Web app manifests, icons, sign-in photos, link preview, offline page and fonts, and the service worker |

### Routes

| Route | Screen |
| --- | --- |
| `/` | Home week and shopping-list entry, or the first-week onboarding for a household without active recipes or menus |
| `/cookbook` | Cookbook on its own, available from My Meals |
| `/saved-menus` | Saved Menus list and week planning |
| `/menus/:menuId` | One week’s menu, with editing and regeneration |
| `/menus/:menuId/shopping-list` | One menu's shopping list |
| `/meals` | My Meals |
| `/meals/new`, `/meals/:id/edit` | Recipe editor |
| `/ingredients` | My Ingredients |
| `/ingredients/new`, `/ingredients/:id/edit` | Name and section of the household's own ingredients. A listed food's edit path redirects to its sheet. |
| `/settings` | Household |

Any other path shows **Page not found** with a link to Home. Record IDs in
paths and preview parameters are UUIDs; an editor path with any other ID shows
the editor's missing-record message without requesting it.

## Patterns

### Authentication

Rails signs people in and keeps the session in a cookie that scripts cannot
read; the client holds no token. See
[Authentication](../reference/api.md#authentication) in the API reference.

The root route gate reads [`GET /me`](../reference/api.md#get-me) through the
account query before mounting the app shell or any data screen, and that answer
always decides. An account opens the app, only a `401` leads to a signed-out
screen, and any other failure, including being offline, offers a retry. **Sign in** replaces the current page
with [`/api/auth/sign_in`](../reference/api.md#get-authsign_in), passing the
current path, query string, and fragment to come back to, and the app language.
The `sign_in` parameter selects the signed-out screen. `failed` shows a retry.
`email_in_use` and `no_account` share the no-access screen, with a message for
each result. Other values show the regular sign-in screen. When the app opens,
the gate removes the parameter from the address without adding a history entry.

A page restored from the browser's back/forward cache with its session closed
loads again, so it cannot keep a pending button or an outdated signed-out screen.

The sign-in screen shows a photo behind its content, in a portrait and a wide
crop from `public/images/`. A `<picture>` downloads only the one that fits: the
wide crop goes with the `beside` variant of `src/styles.css`, which matches the
`wide` breakpoint and phones held sideways. The screen is usable without the
photo, and the service worker does not cache it. `index.html` names
`public/link-preview.jpg`, with the production address, as the image that shared
links show.

A page has one session (`src/api/session.ts`). The first `401` from any request,
or signing out, closes it for good: the transport sends nothing more, the data
screens unmount with their unsaved drafts, and the React Query cache is cleared.
Signing in loads the page again.

`src/auth/signOut.ts` signs out. It calls
[`DELETE /auth/session`](../reference/api.md#delete-authsession), closes the
session, tells the other tabs over a `BroadcastChannel`, and opens the returned
`sign_out_url` to end the Auth0 session. It first marks the tab as leaving, so
once the session closes, this tab shows **Signing out…** instead of the sign-in
screen until the browser leaves; other tabs go straight to the sign-in screen.
The no-access screen stays and reports its own sign-out. If the browser has not
left 10 seconds after the session closed, the sign-in screen returns. If the
request fails,
the session stays open and the screen says so. After account deletion every tab
closes before the request, and shows the sign-in screen even if it fails.

### Navigation, previews, and editors

The header's logo links to Home. Its **Menu** button opens navigation, **Sign
out**, and the language choice. The menu appears as a bottom drawer below 641 px
wide and a popover from 641 px.

The onboarding marks its root with `data-onboarding`, and `App` hides the header
while the page has one, including under the recipe editor opened from it. Its
first step offers the language links it shares with the sign-in screen
(`components/LanguageLinks.tsx`) and sign-out (`useSignOut`, which the menu
also uses).

#### Previews

Recipe and ingredient previews open over the current screen, as a bottom drawer
below 760 px wide and as a centered dialog from 760 px. Swiping the drawer down
by its handle closes it. One preview shows at a time: in a recipe opened from an
ingredient, **Back to meals** returns to the ingredient, and **Close** closes them all.

A preview is stored in the current route's query string (`meal`, `ingredient`,
`ingredientName`, and `previewName`), so a link to it reopens it.
`features/navigation/PreviewController.tsx` turns these parameters into dialogs.
`/ingredients?ingredient=<id>` opens the sheet of any ingredient, used or not.
Only the Ingredients screen's sheet has the **Buying** tab; the one opened from
a shopping line lists recipes.

#### Editors

Recipe and ingredient editors are full pages. Opened from another screen, the
editor keeps that screen mounted underneath, so its filters, selected week,
unsaved input, and scroll position survive. Leaving the editor returns to it,
reopens the preview it came from, and restores focus. Saving returns there too;
a save that reports warnings shows them first, in the editor's own history
entry. A new recipe written from a dish step of the onboarding starts with that
meal time, passed in the editor's navigation state as a default of the form. An editor opened directly returns to its library.

With unsaved changes, leaving the editor, the buying form, or the page asks for
confirmation (`features/navigation/useDiscardGuard.ts`).

### Server data and forms

React Query holds all server data in memory. The account gate uses
`src/auth/queries.ts`. Features define queries and mutations in their own
`queries.ts` files, and screens call them for the data they show. Display
components receive data through props. A save made offline fails at once and is
not sent later. After a save, mutations
update every cached copy of the changed data, such as a recipe inside cached
menus, and invalidate the shopping lists the change affects.

React Hook Form holds form values and validation. When a save returns
`validation_failed`, each entry of `error.fields` is shown beside its field;
row errors such as `ingredients[2].unit` go to the recipe row they came from.

Responses carry codes, never display text. `src/i18n/apiMessages.ts` words each
error code, field error code, and warning in the current language, and falls
back to a generic message for a code it does not know. A save that returns
warnings keeps the editor open on the saved record and lists them; see
[Recipes and ingredients](../guides/recipes-and-ingredients.md).

The recipe form uses labeled example reference data from `demoData.ts` for
eligible load failures. An open form keeps its draft through catalog failures
and retries. Saving requires both catalogs to load. See
[Authentication](#authentication) for auth errors.

#### Dialogs

`useDialog` opens dialogs and `DialogProvider` tracks them. `DialogHost`
renders each one as a Greda `Drawer` below 760 px and a Greda `Dialog` from
760 px; Greda handles dismissal, focus trapping, and scroll locking. Dialog
content receives a `close` function bound to its own dialog, so a slow save
cannot close a dialog opened after it. A dialog given `onDismissRequest` stays
open until its owner closes it, which lets a preview refuse to drop unsaved
changes. If the opener is removed while the
dialog is open, `fallbackFocus` can name a connected element to receive focus
when it closes. Content can call `setTitle` to update the accessible title
and focus it during an in-dialog transition.
A screen that a dialog leads to takes focus with `focusWhenClosed`, which waits
for the last dialog to finish closing instead of racing it; the editor heading
uses it.

#### Shared shopping list

While visible, the shopping list subscribes to `ShoppingListChannel` at
`/cable` on the client's own origin. Each attempt posts to
[`/realtime/tickets`](../reference/api.md#realtime) and uses the resulting ticket
once, in the socket URL. The ticket stays out of the query cache and storage.
Failed attempts retry silently with exponential backoff and jitter. The backoff
resets after the first ping on a confirmed subscription. A 10-second deadline
covers ticket issuance and subscription confirmation, and a confirmed
connection expires after 10 seconds without a frame.

Confirmation and rejection trigger a list read. A dropped connection retries
silently, and if the session ended the next ticket request gets a `401`, which
closes it. Hiding the page stops the connection and
timer. Returning to the foreground reads at once and requests a fresh ticket.
The list also reads every 60 seconds while visible, including while the socket
is connected. Each read sends the cached list's `ETag` in `If-None-Match`, so an
unchanged list costs a `304`. A `304` keeps the latest cached list, including
checklist events that arrive during the read.
Leaving the list, losing the menu, or closing the session ends sync.

The cached list keeps its `version`. An `item_changed` event one version ahead
is applied in place; any other newer event, or a gap, triggers a read; an event
at or below the cached version is ignored. `menu_changed` reads the list and
reloads the menu and its preview. The response to this device's own check is
applied without a read, and a read never replaces the cached list with an older
version. `features/menu/shoppingSync.ts` holds these rules,
`features/menu/cableConnection.ts` owns the WebSocket and retry lifecycle,
`features/menu/useShoppingListSync.ts` handles page visibility and polling,
and `features/menu/queries.ts` handles reads and writes.

### Household

The Household screen opens at `/settings`. It uses the account already read by
the route gate and fetches household details and the separate default people
count through React Query. The people stepper saves after a short pause and
flushes a pending change when the user navigates away. If the write fails
while the screen is open, the stepper returns to the last saved number.
The member list follows the API order. The screen identifies the caller by
normalized email and falls back to the owner row for owners.
When that row reflects an ownership change, the screen uses the new role
immediately and refreshes the account query.

Owners rename the household, invite members, renew a pending member's link,
and remove members through dialogs. Their forms and confirmations share one
bottom bar, `SheetFormActions`. When an invitation or renewal succeeds, the dialog
switches to the link handoff. Its ticket lives in dialog state, and only
membership data enters the query cache. Account deletion closes the session in
every tab and then signs out. See the
[sign-in guide](../guides/sign-in.md#set-your-password) for the handoff steps.

### Languages

The client is available in English and Spanish. The choice is stored in
`localStorage` under `comal.locale` and applies to every open tab. Without a
stored choice, the first supported browser language is used, then English.

Text lives in `src/i18n/en.ts` and `src/i18n/es.ts`, which have the same keys.
Use `useI18n()` and `t()`, with `%{name}` placeholders and `one`/`other`
plural forms. Dates and numbers are formatted for `en-US` or `es-MX`.

The API returns message codes, which the client words in the current language.
The cookbook read includes both languages in the shared cache. Copying a
recipe sends the locale so the API can save its name, instructions, and notes
in that language. User-entered text keeps its original language.

#### Dates

The API's dates are calendar dates (`YYYY-MM-DD`), shown as local dates. Home
and Saved Menus share the date-keyed `GET /home` query for current- and
next-week metadata. `placeWeeks` decides which of those two weeks Saved Menus
shows, and as a card or a row. Both screens keep the last loaded response for the same
week while the new day's request is pending or if it fails. Saved Menus loads
the `GET /menus` summaries independently and groups past weeks by the month
of their start date. The week page reads `GET /menus/:id` for the menu and
`GET /home` for the **Next week** label. The API decides the week boundaries.
The client compares date strings with the device's local date to label a menu
Upcoming, Current, or Past.

### Week page and editing

`WeekScreen` reads the menu and composes the week page. `WeekMenu` uses
`WeekDay` for both read and edit mode at every width. Below the `wide`
breakpoint, `useWeekScroll` tracks the pinned ribbon's active day. At `wide`,
week actions sit in the header.

`ActionBar` keeps the narrow week page actions, onboarding actions, and both
editors’ save controls within reach. It stays in the page flow, includes
safe-area padding, and stops sticking on very short screens. With
`inlineFromWide`, as on the onboarding's first step, it follows the content from
the `wide` breakpoint instead. Bars at the end
of a page supply its bottom spacing. Editing an existing ingredient keeps the
normal page spacing below the deletion section that follows its form.

In an action bar, use `ResponsiveActions` to give actions equal widths on
phones. A single action fills the row. Feedback sits above the actions on
phones and alongside them on desktop. Keep each action label on one line at
360 px and wider, and allow it to wrap within the button at 320 px.
Use the `outline` variant and `lg` size for labeled **Cancel** and **Back**
buttons beside a main action, and for the editor’s standalone **Cancel**.

`EditMealPicker` opens in the shared dialog shell. The slot-options query
supplies eligible swaps and replacements, and the meals query adds meal times
to replacement rows as they become available. Each row submits its change
through the shared slot mutation. `slotChanges.ts` builds the reverse request
from a successful change. The week page’s Undo toast uses the same mutation
and cache updates.

### Styling

Components come from the Greda design system (`@darthcharles/greda`) with its
Comal theme, styled with Tailwind CSS v4 utilities and Greda's semantic tokens.
Comal supplies the font families and shared corner radii. `src/main.tsx` loads the
self-hosted fonts from the `@fontsource-variable` packages, and `index.html`
preloads their Latin files. The first render waits for them, up to one second
(`src/fontsReady.ts`), so text doesn't flash a fallback font.
The app stylesheet defines the responsive breakpoints: `tablet` (641 px),
`desktop` (760 px), and `wide` (901 px). [DESIGN.md](../../DESIGN.md) records the visual design, and
[client/AGENTS.md](../../client/AGENTS.md) the implementation rules.

### PWA and hosting

Production builds register `public/sw.js`. After one successful visit on the same
origin has installed and activated the service worker, a same-origin navigation
that fails to reach the server shows the cached offline page. The page uses
local fonts and the browser's language, with Spanish for `es` locales and English
otherwise. Its retry button reloads the original URL. Requests for precached
public assets can use their cached copies. The service worker handles only
same-origin GET requests, and never `/api`, so it caches no API response.

The host must serve `index.html` for every client route so deep links work, and
proxy `/api` and `/cable` to Rails on the same origin, leaving their paths as
they are.
`manifest.webmanifest` and `manifest.es.webmanifest` describe the installed app
in each language.

The icons in `public/` come from `comal-icon.svg`. After changing it, regenerate
`apple-touch-icon.png` (180 px), `comal-icon-192.png`, and `comal-icon-512.png`.

## Tests

### Unit tests

Vitest runs `src/**/*.test.ts` in Node, without a browser: quantity parsing and
formatting, dates, shopping list grouping and sync rules, Cable retry and
cleanup with fake timers and sockets, recipe and buying
field payloads, the closing of the session, and the
message catalogs, including a message in both languages
for every API error, field error, and warning code.

### Browser tests

The Playwright tests in `client/tests/` run against a Vite server that
Playwright starts on port 4173, with its own dependency cache so a running dev
server does not block it. The tests answer `/api`, `/cable`, and Auth0's logout
address with mocked responses, and need no Auth0 tenant or Rails server. The
server proxies to port 4174, where nothing listens, so an unmocked request
fails. Install Chromium once with `npx playwright install chromium`. Rails
integration, real Auth0 sign-in, PWA installation, offline behavior, and other
browser engines require separate verification.

| Project | Viewport | Runs |
| --- | --- | --- |
| `desktop-chromium` | 1280 × 900 | Every test |
| `tablet-chromium` | 800 × 900 | Tests tagged `@responsive` |
| `mobile-chromium` | 320 × 900 | Tests tagged `@responsive` |
| `phone-chromium` | 390 × 844 | Tests tagged `@responsive` |

Tests run in UTC with the `en-US` locale and a clock fixed at noon on
2026-12-09, the Wednesday of the fixture menu's week.

`tests/fixtures/app.ts` answers the API as a small in-memory backend that
follows [the API reference](../reference/api.md), seeded by `tests/fixtures/data.ts` from
[`docs/fixtures/`](../fixtures/). Its `api` fixture exposes that state and these
helpers. API paths are relative to the `/api` base path, as in the API
reference; `/v2/logout` is Auth0's logout address.

| Helper | Use |
| --- | --- |
| `signedIn` | Whether the browser holds a valid session. Set it to `false` for `401` responses. Signing in and out changes it |
| `calls(method, path)` | The requests a test made, with their bodies and headers |
| `override(method, path, reply, times?)` | Answers matching requests with a fixed reply or an aborted request, until `stop()` or `times` replies |
| `hold(method, path)` | Holds matching requests until `release()`, to observe pending states |
| `cable.send(event)` | Sends a checklist event to matching subscriptions across the browser context |
| `cable.subscriptions()` | Lists the currently subscribed menu IDs across tabs |
| `cable.tickets()` | Lists the ticket presented on each socket attempt, including rejected attempts |
| `cable.disconnect(reason?)` | Drops open sockets, optionally sending a `remote` disconnect first |

The shopping list, recipe editor, ingredient editor, and household settings
have flow tests in their own spec files, and `tests/dialog.spec.ts` covers the
dialog system. `tests/auth.spec.ts` covers sign-in, the account gate, an ended
session, and sign-out across tabs. The shopping list and auth specs cover ticket issuance,
reconnection, polling, and socket cleanup. `tests/libraries.spec.ts` covers My
Meals and My Ingredients. `tests/onboarding.spec.ts` covers the steps,
cookbook copying, own recipes, first-week planning, and recovery from copy and plan errors.
`tests/home.spec.ts` covers the week ribbon, responsive day grids, meal
previews, planning this week, and loading and error states.
`tests/saved-menus.spec.ts` covers planning either week, archive grouping,
navigation, the pinned day ribbon, responsive layout, regeneration, and undoing
slot changes.
`tests/meal-picker.spec.ts` covers the slot picker: search, the random pick,
loading and failed options, saving, and stale slots.
`tests/smoke.spec.ts` covers browsing saved weeks, replacing a repeated recipe,
Spanish API errors, and an editor URL with an invalid ID.
