# Client guide

[Project documentation](../README.md)

Comal is the Meal Planner client: a React, TypeScript, and Vite progressive web
app in `client/`. It is laid out for phones first and widens for tablets and
desktops. This guide covers how the client is built; the
[feature guides](../README.md#feature-guides) describe what each screen does.

- [Commands](#commands)
- [Routes](#routes)
- [Navigation, previews, and editors](#navigation-previews-and-editors)
- [Source layout](#source-layout)
- [Server data and forms](#server-data-and-forms)
- [Languages](#languages)
- [Styling](#styling)
- [PWA and hosting](#pwa-and-hosting)
- [Browser tests](#browser-tests)

## Commands

Run from `client/` after `npm install`:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite at `http://localhost:5173/` |
| `npm run build` | Type-check with `tsc -b` and build into `dist/` |
| `npm run preview` | Serve the built `dist/` |
| `npm run lint`, `npm run lint:fix` | ESLint, failing on warnings |
| `npm run format:check`, `npm run format` | Prettier |
| `npm run test:browser` | Playwright browser tests |
| `npm run test:browser:ui` | Playwright's interactive runner |
| `npx tsc -p tsconfig.tests.json` | Type-check the browser tests |

The client calls the API at `VITE_API_URL`, default `http://127.0.0.1:3000`.
Set it in `client/.env`; `client/.env.example` shows the format.
[AGENTS.md](../AGENTS.md#verification-expectations) says when to run checks.

## Routes

| Route | Screen |
| --- | --- |
| `/` | Home: today's meals, this week, and next week's plan |
| `/saved-menus` | Saved Menus |
| `/menus/:menuId/shopping-list` | One menu's shopping list |
| `/meals` | My Meals |
| `/meals/new`, `/meals/:id/edit` | Recipe editor |
| `/ingredients` | My Ingredients |
| `/ingredients/new`, `/ingredients/:id/edit` | Ingredient editor |

Any other path shows **Page not found** with a link to Home.

## Navigation, previews, and editors

The header's logo links to Home. Its **Menu** button opens navigation, **Add a
meal**, and the language choice: as a bottom drawer below 641 px wide, and as a
popover from 641 px.

### Previews

Recipe and ingredient previews open over the current screen, as a bottom drawer
below 760 px wide and as a centered dialog from 760 px. Swiping the drawer down
by its handle closes it. One preview shows at a time: in a recipe opened from an
ingredient, **Back to meals** returns to the ingredient, and **Close** closes them all.

A preview is stored in the current route's query string (`meal`, `ingredient`,
`ingredientName`, and `previewName`), so a link to it reopens it.
`features/navigation/PreviewController.tsx` turns these parameters into dialogs.

### Editors

Recipe and ingredient editors are full pages. Opened from another screen, the
editor keeps that screen mounted underneath, so its filters, selected week,
unsaved input, and scroll position survive. Leaving the editor returns to it,
reopens the preview it came from, and restores focus. An editor opened directly
returns to its library.

With unsaved changes, leaving the editor or the page asks for confirmation.

## Source layout

| Location | Contents |
| --- | --- |
| `src/main.tsx` | Providers and service worker registration |
| `src/App.tsx` | Shell and routes |
| `src/api.ts` | Every HTTP request to the API |
| `src/types.ts` | API request and response types |
| `src/queryClient.ts`, `src/queryKeys.ts` | React Query client and cache keys |
| `src/features/menu/` | Home, Saved Menus, menu editing, and shopping lists |
| `src/features/meals/` | My Meals, recipe previews, and the recipe form |
| `src/features/ingredients/` | My Ingredients, the ingredient form, and buying preferences |
| `src/features/navigation/` | Previews, editor pages, and unsaved-change prompts |
| `src/hooks/` | Shared React hooks, such as `useMediaQuery` |
| `src/components/` | Shared components, including the dialog system in `components/dialog/` |
| `src/i18n/` | Translations and locale helpers |
| `src/demoData.ts` | Example data shown when the API cannot be reached |
| `src/styles.css`, `src/theme.css` | Tailwind and Greda setup |
| `public/` | Web app manifests, icons, and the service worker |

## Server data and forms

React Query holds all server data in memory. Each feature's `queries.ts`
defines its queries and mutations, and screens call them for the data they
show; display components receive data through props. After a save, mutations
update every cached copy of the changed data, such as a recipe inside cached
menus, and invalidate the shopping lists the change affects.

React Hook Form holds form values and validation.

When My Meals or the recipe form's reference data cannot be loaded, the screen
shows labeled example data from `demoData.ts`.

### Dialogs

`useDialog` opens dialogs and `DialogProvider` tracks them. `DialogHost`
renders each one as a Greda `Drawer` below 760 px and a Greda `Dialog` from
760 px; Greda handles dismissal, focus trapping, and scroll locking. Dialog
content receives a `close` function bound to its own dialog, so a slow save
cannot close a dialog opened after it.

### Shared shopping list

The shopping list page reads the saved list and subscribes to
`ShoppingListChannel` over Action Cable at `/cable` on the API's origin. An
event, a connection or reconnection, a rejected subscription, and returning to
the foreground each trigger a read; a 30-second timer reads while the page is
visible. `features/menu/useShoppingListSync.ts` manages the subscription and
timer, and `features/menu/queries.ts` the reads and check writes.

## Languages

The client is available in English and Spanish. The choice is stored in
`localStorage` under `comal.locale` and applies to every open tab. Without a
stored choice, the first supported browser language is used, then English.

Text lives in `src/i18n/en.ts` and `src/i18n/es.ts`, which have the same keys.
Use `useI18n()` and `t()`, with `%{name}` placeholders and `one`/`other`
plural forms. Dates and numbers are formatted for `en-US` or `es-MX`.

Every request sends `Accept-Language`, and menu cache keys include the
language, because the API translates generation notices. API codes and
user-entered text are never translated.

### Dates

Menu dates use date-fns with `@date-fns/utc`, so a menu's dates keep the
calendar day the API sends. Today, and the Upcoming, Current, and Past labels,
use the device's local date.

## Styling

Components come from the Greda design system (`@darthcharles/greda`) with its
Comal theme, styled with Tailwind CSS v4 utilities and Greda's semantic tokens.
The client's breakpoints are `tablet` (641 px), `desktop` (760 px), and `wide`
(901 px). [DESIGN.md](../DESIGN.md) records the visual design, and
[client/AGENTS.md](../client/AGENTS.md) the implementation rules.

## PWA and hosting

Production builds register `public/sw.js`. The service worker caches the app
shell, both language manifests, and the icons. Requests go to the network
first; when the network fails, page navigations fall back to the cached shell
and other cached files are served from the cache. API responses are not cached.

The host must serve `index.html` for every client route so deep links work.
`manifest.webmanifest` and `manifest.es.webmanifest` describe the installed app
in each language.

The icons in `public/` come from `comal-icon.svg`. After changing it, regenerate
`apple-touch-icon.png` (180 px), `comal-icon-192.png`, and `comal-icon-512.png`.

## Browser tests

The Playwright tests in `client/tests/` run against a Vite server that
Playwright starts on port 4173, with the API URL pointed at port 4174, where
the tests answer every request with mocked responses. They need no Rails server
and do not cover Rails, installation as a PWA, offline behavior, or browsers
other than Chromium. Install the browser once with `npx playwright install chromium`.

| Project | Viewport | Runs |
| --- | --- | --- |
| `desktop-chromium` | 1280 × 900 | Every test |
| `tablet-chromium` | 800 × 900 | Tests tagged `@responsive` |
| `mobile-chromium` | 320 × 900 | Tests tagged `@responsive` |

Tests run in UTC with the `en-US` locale. Shared mocks and test data are in
`tests/fixtures/app.ts` and `tests/fixtures/data.ts`; the shared checklist
cases come from [`docs/fixtures/shared-shopping-list.json`](fixtures/shared-shopping-list.json).
