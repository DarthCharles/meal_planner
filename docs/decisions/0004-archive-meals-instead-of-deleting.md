# 0004. Meals are archived instead of deleted

[Decision records](README.md)

**Status: accepted.**

## Context

Almost every recipe appears in some menu. Deleting a meal removed its slots
from every menu, past ones included, which rewrote the household's history.

## Decision

Removing a meal sets `archived_at`. An archived meal is hidden from the
library, from generation, and from replacements; menus that use it keep it.

Not chosen: refusing to delete a scheduled meal with a `409`.

## Consequences

- Past menus stay complete.
- My Meals has an **Archived** view, and `GET /meals?archived=true` lists archived meals.
- See [Deleting records](../reference/database.md#deleting-records).
