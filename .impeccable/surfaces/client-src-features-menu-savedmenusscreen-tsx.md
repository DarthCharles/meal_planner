---
version: 1
slug: "client-src-features-menu-savedmenusscreen-tsx"
primary_target: "client/src/features/menu/SavedMenusScreen.tsx"
related_targets: ["client/src/features/menu/SavedWeek.tsx", "client/src/features/menu/WeekScreen.tsx"]
---

# Saved menus and week page (v2)

Mode: Operate. References: `.impeccable/mocks/decision/saved-final.html` (list,
68 weeks, next week unplanned) and `week-cards.html` (week page, next week
planned), phone, 390 × 844. Refined by `saved-phone.html` (phone) and
`saved-desk-a.html` (wide list), which win. Plan: `docs/plans/redesign-v2-screens/saved-menus.md`.

## Direction contract

THESIS: Saved Menus is where the household looks ahead. Next week leads, ready
to plan or open; this week follows; years of history stay scannable. When this
week has no menu, it leads on weekdays, and on weekends it is a row with a
secondary **Plan** under next week. A saved menu is never hidden. Planning a
week lives here, and editing starts from the week page.

OWN-WORLD: Comal as it is: cream surface, Lora headings, Source Sans 3 text, Greda primitives. Cards keep
`border-secondary`; meal times are plain muted text, as on Home. Status labels (Upcoming, Current, Past) use the
existing secondary and accent badge roles. No new colors, fonts, or textures.

STORY: **Plan this week** and **Plan next week** plan in place. The next-week card turns into **Open** and
**Shopping list**. Every week row opens its week page. The newest month starts
open, earlier months and years start folded, and opened folds stay
open for the session. On the week page the ribbon scrolls to a day and tracks
the day in view; the page opens at today on the current week. The action bar's
**Edit menu** enters edit mode on the same layout. **Regenerate menu** sits in
the overflow menu, asks first, and is hidden on past weeks.

FIRST VIEWPORT: List: header with "Saved menus" and the week count; the
leading week card with its dates in display type and one primary action; the
other week's row when it is shown; the first month group. Week page: Back, the
week label and status, dates in display type, the pinned ribbon, day cards with
one row per slot, and the fixed action bar.

## Boundaries and acceptance

Data from `GET /menus`, `GET /home`, `GET /menus/:id`, `POST /menus`, and
regenerate. No week appears twice. The week page does not show the people
count. Errors: `insufficient_meals` names the meal times short of recipes and
links to Meals; `menu_exists` reloads to the planned card; `menu_in_past` says
the week has ended. Loading skeletons; load error with Try again. Wide screens,
from `wide`: the list becomes two columns (this and next week, then past weeks);
each day on the week page becomes a compact row with the date on the left and
labelled meals side by side, without the ribbon, and actions move to the header.
One day component serves every width.
