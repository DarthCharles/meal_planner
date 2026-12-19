---
version: 1
slug: "client-src-features-menu-shoppinglistscreen-tsx"
primary_target: "client/src/features/menu/ShoppingListScreen.tsx"
related_targets: ["client/src/features/menu/ShoppingReceipt.tsx", "client/src/features/navigation/EditorScreen.tsx"]
---

# Shopping list, previews, and editors

Mode: Operate. Reference: `.impeccable/mocks/shopping-navigation.html`, single
preview, desktop and mobile.

## Direction contract

THESIS: The receipt is the primary surface. One preview gives a quick
ingredient-to-meal glance; recipes and ingredients are edited on dedicated pages
reached directly from that preview.

OWN-WORLD: Inherit Comal's clay action color, cream surfaces, Lora headings,
Source Sans 3 controls, receipt monospace, and Greda primitives. Navigation lives in
the header's Menu.

STORY: Selecting an ingredient on the receipt opens its use this week; selecting
a meal replaces the preview's contents. Back returns to the ingredient; Close
returns to the list. Edit opens the editor page; Save or Cancel returns to the
preview or library it came from.

FIRST VIEWPORT: The receipt. Previews are a bottom drawer below 760px and a
compact centered dialog from 760px, with a secondary Edit ingredient action.
Editor pages use the shared centered page container, with clear form groups and
wrapping footer actions.

## Boundaries and acceptance

Client surface over the existing API. While an editor is open, the screen
beneath keeps its shopping progress, unsaved people count, library filters,
selected week, and scroll position. Unsaved forms ask before leaving. Direct
editor URLs handle loading, errors, retry, and missing items. Previews live in
the URL, so browser Back and Forward move through them. English and Spanish
labels change together.

## In-store use

The list is a phone checklist at the supermarket; a check means the item is in
the cart. Keep the receipt's one-, two-, and three-column layout. The header
stays compact, with the people control behind Adjust. Progress stays visible
while scrolling, and checkboxes have 44px-wide targets. Checked rows stay in
place. Checks are shared by every device once shopping starts, and a failed
check offers a retry beside its row.
