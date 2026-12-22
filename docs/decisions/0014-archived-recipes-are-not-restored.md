# 0014. Archived recipes cannot be restored

[Decision records](README.md)

**Status: accepted.**

## Context

Decided 2026-12-20. Removing a recipe archives it, and past menus keep it
([0004](0004-archive-meals-instead-of-deleting.md)). The Meals library has an
**Archived** view that lists those recipes.

## Decision

The archived view is for reference only and has no restore action. The API
has no route that clears `archived_at`; see
[Meals API](../reference/api.md#meals) and
[Browse recipes](../guides/recipes-and-ingredients.md#browse-recipes).

Not chosen: a **Restore** action in the archived view.

## Consequences

- Archiving is final from the app. To use a recipe again, add it again.
- Adding restore later needs an API route and a client action, with nothing
  to migrate: archived recipes keep all their data.
