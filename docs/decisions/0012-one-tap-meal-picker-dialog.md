# 0012. The meal picker is a dialog and saves in one tap

[Decision records](README.md)

**Status: accepted.**

## Context

Decided 2026-12-20. The usual editing session reviews a freshly planned week
and changes several slots before shopping. Each change goes through the slot
picker, so its shell and the steps after a choice set the pace of the session.

## Decision

The picker opens as a dialog over the week at every width. **Swap** and
**Use** save the change at once and close the picker, and the notification
that follows offers **Undo**. See [Edit a menu](../guides/menus.md#edit-a-menu).

Not chosen:

- A full page for the picker on phones. A dialog keeps the week behind it, and
  closing it returns to the same place.
- A confirmation step before saving. Undo reverses a mistake in one tap, so
  every correct change would pay for a step only a mistake needs.

## Consequences

- A change and its undo each take one tap after choosing.
- Only the latest change can be undone; see
  [0013](0013-no-undo-for-a-recipe-already-scheduled.md) for when Undo is not
  offered.
- **I'm feeling lucky** jumps to a recipe instead of using it, because nothing
  else stands between a choice and the save.
