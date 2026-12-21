---
version: 1
slug: "eatures-ingredients-ingredientsscreen-tsx-63dc21cd"
primary_target: "client/src/features/ingredients/IngredientsScreen.tsx"
related_targets: []
---

# Ingredients catalog (v2)

Mode: Operate. Reference: `.impeccable/mocks/decision/ingr-final.html`, phone,
390 × 844, 212 ingredients, 3 uncategorized. Plan:
`docs/plans/v2-screens/ingredients-v2.md`.

## Direction contract

THESIS: The catalog is kept in shape for the shopping list. It groups the way
the shopping list does, and uncategorized ingredients come first so they are
easy to find and fix. It works exactly like Meals.

OWN-WORLD: The Meals library's world and components: the same header, tan search
panel, grouped list, and rows. Greda Select for the category control. No new
colors, fonts, or textures; status badges use the existing secondary and accent
roles.

STORY: Search and the Category select combine. **Unused · N** switches the same
list to unused ingredients, with a way back. The panel collapses to a compact bar on scroll. A row opens
an ingredient preview in a phone drawer or desktop dialog. **Choose category**
on an uncategorized row opens the ingredient editor. Closing the preview or
cancelling the editor preserves scroll, search, and filters.

FIRST VIEWPORT: Header with "Ingredients", "212 ingredients · 3 uncategorized",
and a primary **+ Add ingredient**; the search panel with the control row;
the Uncategorized group with its count and marked rows, then the first shopping
category. Rows show the name and the recipe count or **Unused**, at least 44 px.

## Boundaries and acceptance

Data from `GET /ingredients` only; category order from the shopping category
catalog, with Uncategorized moved first. No "needs setup" claim. States:
nothing uncategorized (no group, no count suffix), empty catalog (invitation
noting recipes add ingredients too), one category selected, no results (one
action clears all), long names wrap with the marker visible, loading skeletons,
load error with Try again. Wide screens: the same page with a max width.
