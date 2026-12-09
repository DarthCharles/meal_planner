---
version: 1
slug: "client-src-features-menu-savedmenusscreen-tsx"
primary_target: "client/src/features/menu/SavedMenusScreen.tsx"
related_targets: ["client/src/features/menu/NextWeekPlan.tsx"]
---

# Saved menus and week page (v2)

Mode: Operate. References: `.impeccable/mocks/decision/saved-final.html` (list,
68 weeks, next week unplanned) and `week-cards.html` (week page, next week
planned), phone, 390 × 844. Plan: `docs/plans/v2-screens/saved-menus-v2.md`.

## Direction contract

THESIS: Saved Menus is where the household looks ahead. Next week leads, ready
to plan or open; this week follows; years of history stay scannable. Planning
next week lives here, and editing starts from the week page.

OWN-WORLD: Comal as it is: cream surface, Fraunces for the title and week
dates, DM Sans rows, Greda primitives. The next-week card and the day in view
use the action-colored border. Status labels (Upcoming, Current, Past) use the
existing secondary and accent badge roles. No new colors, fonts, or textures.

STORY: **Plan next week** plans in place and turns the card into **Open** and
**Shopping list**. Every week row opens its week page. The current and later
months start open, earlier months and years start folded, and opened folds stay
open for the session. On the week page the ribbon scrolls to a day and tracks
the day in view; the page opens at today on the current week. The action bar's
**Edit menu** enters edit mode on the same layout. **Regenerate menu** sits in
the overflow menu, asks first, and is hidden on past weeks.

FIRST VIEWPORT: List: header with "Saved menus" and the week count; the
next-week card with its dates in display type and one primary action; the
this-week row with **Current**; the first month group. Week page: Back, the
week label and status, dates in display type, the pinned ribbon, day cards with
one row per slot, and the fixed action bar.

## Boundaries and acceptance

Data from `GET /menus`, `GET /home`, `GET /menus/:id`, `POST /menus`, and
regenerate. No week appears twice. The week page does not show the people
count. Errors: `insufficient_meals` names the meal times short of recipes and
links to Meals; `menu_exists` reloads to the planned card; `menu_in_past` says
the week has ended. Loading skeletons; load error with Try again. Wide screens:
the same pages with a max width.
