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
| `npm run dev` | Start Vite at `http://localhost:5173/` |
| `npm run build` | Type-check with `tsc -b` and build into `dist/` |
| `npm run preview` | Serve the built `dist/` |
| `npm run lint`, `npm run lint:fix` | ESLint, failing on warnings |
| `npm run format:check`, `npm run format` | Prettier |
| `npm run test:unit` | Vitest unit tests |
| `npm run test:browser` | Playwright browser tests |
| `npm run test:browser:ui` | Playwright's interactive runner |
| `npx tsc -p tsconfig.tests.json` | Type-check the browser tests |

In development, `VITE_API_URL` defaults to `http://127.0.0.1:3000`.
Set it in `client/.env`; `client/.env.example` shows the format.
For [phone development](setup.md#open-the-app-on-a-phone), `bin/dev --lan`
launches Vite over HTTPS and sets `VITE_API_URL` to `/api`. Vite removes the
prefix when forwarding HTTP requests and proxies `/cable` as a WebSocket to
Rails on loopback. The browser uses the Vite origin for both connections.

Set `VITE_AUTH0_DOMAIN` to the development Auth0 tenant hostname,
`VITE_AUTH0_CLIENT_ID` to its single-page application client ID, and
`VITE_AUTH0_AUDIENCE` to the API identifier registered in Auth0.
`client/.env.example` uses placeholders for these values.

[AGENTS.md](../../AGENTS.md#verification-expectations) says when to run checks.

### Production API URL

Set `VITE_API_URL` before building. For deployment, use an HTTPS base URL such
as `https://api.example.com` or a root-relative path such as `/api` when the
client host proxies API requests.

For local builds, an explicitly configured HTTP URL at `localhost`,
`127.0.0.1`, or `[::1]` also works. The build rejects missing values and HTTP
URLs at any other host. CI sets `/api` for its build step.

## Source layout

| Location | Contents |
| --- | --- |
| `src/main.tsx` | Providers and service worker registration |
| `src/App.tsx` | Shell and routes |
| `src/auth/` | Auth0 configuration, account query, sign-in and no-access screens, API bridge, and tab sign-out |
| `src/api/` | Every HTTP request to the API: one module per domain (`meals.ts`, `menus.ts`, `shoppingList.ts`, `realtime.ts`, and so on), the authenticated transport in `client.ts` and `session.ts`, and the errors it throws in `errors.ts`; import from `src/api` |
| `src/api/types/` | Response types generated from the API's serializers, imported as `@api/types`; see [Generated client types](backend.md#generated-client-types) |
| `src/ingredientNames.ts`, `src/ingredientSearch.ts` | The name shown and its order in the current language, and search over names and synonyms |
| `src/types.ts` | Request payloads, form values, and the warning and checklist event shapes the generator does not cover |
| `src/queryClient.ts`, `src/queryKeys.ts` | React Query client and cache keys |
| `src/features/menu/` | Home, the Saved Menus list, individual week pages, menu editing, and shopping lists |
| `src/features/meals/` | My Meals, recipe previews, and the recipe form |
| `src/features/ingredients/` | My Ingredients, the ingredient sheet with the buying form, and the editor for the household's own ingredients. `buying.ts` converts between the form and the API. |
| `src/features/navigation/` | Previews, editor pages, and unsaved-change prompts |
| `src/features/settings/` | Household details, people count, members, and account deletion |
| `src/hooks/` | Shared React hooks, such as `useMediaQuery` |
| `src/components/` | Shared components, including the dialog system in `components/dialog/` |
| `src/i18n/` | Translations, locale helpers, and `apiMessages.ts`, which words API error codes, field errors, and warnings |
| `src/demoData.ts` | Meal types and units the recipe form falls back to when the API cannot load them |
| `src/styles.css` | Tailwind and Greda setup |
| `public/` | Web app manifests, icons, offline page and fonts, and the service worker |

### Routes

| Route | Screen |
| --- | --- |
| `/callback` | Auth0 sign-in callback |
| `/` | Home week view and current week's shopping-list entry |
| `/saved-menus` | Saved Menus list and next-week planning |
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

Sign-in requires HTTPS or a local loopback address. On insecure origins the
client shows an explanation before starting Auth0. The provider initializes
before the router mounts. Sign-in passes the selected app language to Auth0 as
`ui_locales`. After sign-in, the callback replaces its URL with
the original same-origin path, query string, and fragment carried in Auth0
`appState`. The root route gate checks [`GET /me`](../reference/api.md#get-me)
through the account query before mounting the app shell or any data screen.

After the account check succeeds, the client sets a browser-local
`comal.hasSignedIn` flag. The flag contains no account data, survives sign-out,
and selects the returning sign-in screen. If browser storage is unavailable,
the sign-in screen uses Welcome.

`ApiAuthBridge` registers the provider's token getter before mounting the
router. Every API request uses an access token from that getter, including
checklist reads with `If-None-Match`. Concurrent `401` responses share one
forced renewal. GET requests replay once with the renewed token. A failed write
returns its `401` so the user can resubmit it. If Auth0 requires interaction or
the replay returns a second `401`, the route gate shows sign-in at the current
URL. The API transport owns the session state. When any API request returns
`403 account_required`, the transport blocks further requests and closes the
gate. The no-access screen uses the email from the Auth0 profile when available
and offers the same sign-out action as the app shell.

An initialization error shows a sign-in retry. A `503 authentication_unavailable`
shows a retry through the account gate or the current screen or form. Other
account-query failures also offer a retry. Authentication errors do not use
the example-data fallback.

Forced sign-in, sign-out, and loss of account access unmount data screens and
discard in-memory drafts. `SignOutProvider` cancels queries and clears the React
Query cache once per session closure. A closed gate unmounts the account query
along with the data screens. On sign-out, the initiating tab ends the Auth0
session and sends a `BroadcastChannel` message. Other open tabs receive the
message, clear their app data, and log out locally without redirecting.

For each client origin, register that origin plus `/callback` as an Allowed
Callback URL in Auth0. Register the origin itself as an Allowed Logout URL
and an Allowed Web Origin.

### Navigation, previews, and editors

The header's logo links to Home. Its **Menu** button opens navigation, **Add a
meal**, **Sign out**, and the language choice. The menu appears as a bottom
drawer below 641 px wide and a popover from 641 px.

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
reopens the preview it came from, and restores focus. An editor opened directly
returns to its library.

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
`/cable` on the resolved API origin. A relative API URL uses the browser's
origin. Each attempt posts to [`/realtime/tickets`](../reference/api.md#realtime)
with the current bearer token and uses the resulting ticket once, in the
socket URL. The ticket stays out of the query cache and storage. Failed
attempts retry silently with exponential backoff and jitter. The backoff
resets after the first ping on a confirmed subscription. A 10-second deadline
covers ticket issuance and subscription confirmation, and a confirmed
connection expires after 10 seconds without a frame.

Confirmation and rejection trigger a list read. A dropped connection retries
silently, and if access was revoked the next ticket request gets an account
denial and closes the route gate. Hiding the page stops the connection and
timer. Returning to the foreground reads at once and requests a fresh ticket.
The list also reads every 60 seconds while visible, including while the socket
is connected. Each read sends the cached list's `ETag` in `If-None-Match`, so an
unchanged list costs a `304`. A `304` keeps the latest cached list, including
checklist events that arrive during the read.
Leaving the list, losing the menu, signing out, or a session block ends sync.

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
normalized email when available and falls back to the owner row for owners.
When that row reflects an ownership change, the screen uses the new role
immediately and refreshes the account query.

Owners rename the household, invite members, renew a pending member's link,
and remove members through dialogs. The invitation button includes the email
for the owner to check. When an invitation or renewal succeeds, the dialog
switches to the link handoff. Its ticket lives in dialog state, and only
membership data enters the query cache. Account deletion uses the same
sign-out and draft cleanup as the rest of the app. See the
[sign-in guide](../guides/sign-in.md#set-your-password) for the handoff steps.

### Languages

The client is available in English and Spanish. The choice is stored in
`localStorage` under `comal.locale` and applies to every open tab. Without a
stored choice, the first supported browser language is used, then English.

Text lives in `src/i18n/en.ts` and `src/i18n/es.ts`, which have the same keys.
Use `useI18n()` and `t()`, with `%{name}` placeholders and `one`/`other`
plural forms. Dates and numbers are formatted for `en-US` or `es-MX`.

The API returns codes, not text, so requests carry no language and cached data
is shared across languages. User-entered text is never translated.

#### Dates

The API's dates are calendar dates (`YYYY-MM-DD`), shown as local dates. Home
and Saved Menus share the date-keyed `GET /home` query for current- and
next-week metadata. Both screens keep the last loaded response for the same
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

`ActionBar` keeps the narrow week page actions and both editors’ save controls
within reach. It stays in the page flow, includes safe-area padding, and stops
sticking on very short screens. Bars at the end of a page supply its bottom
spacing. Editing an existing ingredient keeps the normal page spacing below
the deletion section that follows its form.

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
public assets can use their cached copies. The fallback applies only to same-origin
GET requests without an `Authorization` header.

The host must serve `index.html` for every client route so deep links work.
`manifest.webmanifest` and `manifest.es.webmanifest` describe the installed app
in each language.

The icons in `public/` come from `comal-icon.svg`. After changing it, regenerate
`apple-touch-icon.png` (180 px), `comal-icon-192.png`, and `comal-icon-512.png`.

## Tests

### Unit tests

Vitest runs `src/**/*.test.ts` in Node, without a browser: quantity parsing and
formatting, dates, shopping list grouping and sync rules, Cable retry and
cleanup with fake timers and sockets, recipe and buying
field payloads, token renewal and request replay, sign-in helpers, and the
message catalogs, including a message in both languages
for every API error, field error, and warning code.

### Browser tests

The Playwright tests in `client/tests/` run against a Vite server that
Playwright starts on port 4173 in `playwright` mode. This mode substitutes the
Auth0 SDK with `tests/fixtures/auth0.tsx`. The API URL points at port 4174 and
the tests answer requests with mocked responses. They need no Auth0 tenant or
Rails server. Install Chromium once with `npx playwright install chromium`.
Rails integration, real Auth0 sign-in, PWA installation, offline behavior, and
other browser engines require separate verification.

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
helpers:

| Helper | Use |
| --- | --- |
| `calls(method, path)` | The requests a test made, with their bodies and headers |
| `override(method, path, reply, times?)` | Answers matching requests with a fixed reply or an aborted request, until `stop()` or `times` replies |
| `hold(method, path)` | Holds matching requests until `release()`, to observe pending states |
| `cable.send(event)` | Sends a checklist event to matching subscriptions across the browser context |
| `cable.subscriptions()` | Lists the currently subscribed menu IDs across tabs |
| `cable.tickets()` | Lists the ticket presented on each socket attempt, including rejected attempts |
| `cable.disconnect(reason?)` | Drops open sockets, optionally sending a `remote` disconnect first |

The shopping list, recipe editor, ingredient editor, and household settings
have flow tests in their own spec files, and `tests/dialog.spec.ts` covers the
dialog system. `tests/auth.spec.ts` covers sign-in, the account gate, token renewal,
and sign-out across tabs. The shopping list and auth specs cover ticket issuance,
reconnection, polling, and socket cleanup. `tests/libraries.spec.ts` covers My
Meals and My Ingredients.
`tests/home.spec.ts` covers the week ribbon, responsive day grids, meal
previews, and loading and error states. `tests/saved-menus.spec.ts` covers planning,
archive grouping, navigation, the pinned day ribbon, responsive layout,
regeneration, and undoing slot changes.
`tests/smoke.spec.ts` covers browsing saved weeks, the slot picker, Spanish API
errors, and an editor URL with an invalid ID.
