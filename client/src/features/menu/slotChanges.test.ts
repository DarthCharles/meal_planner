import { describe, expect, it } from "vitest";

import { reverseSlotChange } from "./slotChanges";

describe("reverseSlotChange", () => {
  it("restores the previous meal only if the replacement is still in the slot", () => {
    expect(
      reverseSlotChange({
        kind: "replace",
        slotId: "dinner",
        payload: { expected_meal_id: "old", meal_id: "new" },
      }),
    ).toEqual({
      kind: "replace",
      slotId: "dinner",
      payload: { expected_meal_id: "new", meal_id: "old" },
    });
  });

  it("swaps the same slots, expecting the meal each received", () => {
    expect(
      reverseSlotChange({
        kind: "swap",
        payload: {
          a: { slot_id: "monday", expected_meal_id: "rice" },
          b: { slot_id: "thursday", expected_meal_id: "pasta" },
        },
      }),
    ).toEqual({
      kind: "swap",
      payload: {
        a: { slot_id: "monday", expected_meal_id: "pasta" },
        b: { slot_id: "thursday", expected_meal_id: "rice" },
      },
    });
  });
});
