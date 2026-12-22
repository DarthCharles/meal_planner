import { describe, expect, it } from "vitest";

import { ApiError, NetworkError, refusedMealIds } from "./errors";

describe("refusals", () => {
  it("lists the meals behind a refused write", () => {
    const error = new ApiError(409, "used_in_packages", {}, { meal_ids: ["a", "b"] });
    expect(refusedMealIds(error)).toEqual(["a", "b"]);
  });

  it("lists none for any other failure", () => {
    expect(refusedMealIds(new ApiError(404, "ingredient_not_found"))).toEqual([]);
    expect(refusedMealIds(new NetworkError())).toEqual([]);
    expect(refusedMealIds(null)).toEqual([]);
  });
});
