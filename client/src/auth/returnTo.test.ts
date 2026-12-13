import { expect, it } from "vitest";

import { safeReturnTo } from "./returnTo";

const origin = "https://comal.example";

it("keeps a same-origin relative path, query, and fragment intact", () => {
  const destination = "/saved-menus?meal=recipe#preview";
  expect(safeReturnTo(destination, origin)).toBe(destination);
});

it.each([
  undefined,
  "saved-menus",
  "https://comal.example/saved-menus",
  "https://unsafe.invalid/",
  "//unsafe.invalid/",
  "/\\unsafe.invalid/",
  "/%2e%2e//unsafe.invalid/",
])("falls back to Home for %s", (destination) => {
  expect(safeReturnTo(destination, origin)).toBe("/");
});
