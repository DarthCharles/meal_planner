---
version: 1
slug: "features-meals-firstrecipeinvitation-tsx-02de2cb9"
primary_target: "client/src/features/meals/FirstRecipeInvitation.tsx"
related_targets: ["client/src/features/menu/MenuScreen.tsx","client/src/features/meals/MealsScreen.tsx","client/src/features/menu/NextWeekCard.tsx"]
---

# First-recipe invitation

Mode: Operate. Reference: `.impeccable/mocks/decision/safe-button.html`
(left phone: the invitation; right phone: after saving).
seed: none (pinned)

## Direction contract

THESIS: A household with no recipes has one thing to do: add one it already
knows how to cook. A message and a button, nothing else to decide.

OWN-WORLD: Comal as it is: Greda `Button`, semantic tokens, title typography,
and Comal's flower without its tile, terracotta petals around the sage center.
No new colors, fonts, or illustration.

STORY: **Add recipe** opens the editor. Saving the first recipe opens My Meals,
where it is listed. Leaving without saving returns to the button.

FIRST VIEWPORT: The flower (decorative), the heading, and one line, centered
under the app header; the header already shows the tile. On a phone the one
primary button sits at the bottom of the screen, full width, where the action
bar puts its buttons, with no border line; the centered group takes the space
above it. From tablet up the button follows the text at its natural width.

## Boundaries and acceptance

Home with no active recipes and no menu this week, and empty My Meals, render the
same component. The Next week card in Saved Menus uses the same text and button in
its own layout. Loading and failed requests never show it. Exactly one add button
on an empty My Meals. Spanish and English, phone and desktop, light and dark.
