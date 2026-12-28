# 0019. Households save their own copies of cookbook recipes

[Decision records](README.md)

**Status: accepted.**

## Context

People edit recipes to match how they cook. The cookbook is also updated
over time, so keeping a live reference to an entry would let catalog edits
change a meal a household already cooks or has on its menu.

## Decision

Copy each selected recipe into the household as an ordinary meal. Save the
text in the selected language and scale the quantities to the household's
people count at copy time. Keep the cookbook code to recognize a recipe
the household has already copied. See the [cookbook API](../reference/api.md#cookbook).

## Consequences

- People can edit their copies, and later cookbook edits leave their meals alone.
- Menus and shopping lists use the same meal records and ingredient rows for
  cookbook copies and recipes people enter themselves.
- Cookbook corrections reach future copies only. A saved copy keeps its
  servings and quantities when the household changes its people count.
