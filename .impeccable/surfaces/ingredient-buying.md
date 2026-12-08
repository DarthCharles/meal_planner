---
version: 1
slug: "ingredient-buying"
primary_target: "client/src/features/ingredients/IngredientShoppingEditor.tsx"
related_targets: ["client/src/features/ingredients/IngredientShoppingFields.tsx", "client/src/features/ingredients/shoppingProfileForm.ts"]
---

# Ingredient buying preference

Mode: Operate. The buying section of the ingredient editor, within Comal's visual world.

**How do you buy this ingredient?** is one select with five choices: Use recipe
measurements, By the piece, By weight, By volume, and In a package. Only the
fields the choice needs appear beneath it: the weight of one piece for the
piece, weight, and volume choices; the package type and its optional contents
for the package choice. Paired fields sit side by side from tablet width and
stack on phones.

The section saves on its own with an outline **Save buying preference** button,
enabled only when the preference has changed, and announces the result in a
status message beside it. Choosing Use recipe measurements and saving removes
the preference. Field errors appear as caption text beside their field;
request errors appear as an alert above the button.

Use Comal semantic tokens, a Fraunces section heading, DM Sans labels and
values, visible field labels, and 44px touch targets. Keep English and Spanish
labels in step.
