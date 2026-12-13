import { expect, it } from "vitest";

import { formatSignInDate } from "./signInDate";

const localDate = new Date(2026, 11, 12, 12);

it("formats the device date in US English", () => {
  expect(formatSignInDate(localDate, "en-US")).toBe("Sat, Dec 12, 2026");
});

it("formats the device date in Mexican Spanish", () => {
  expect(formatSignInDate(localDate, "es-MX")).toMatch(
    /^sáb\.?[ ,]+12(?: de)?\s+dic\.?(?: de)?\s+2026$/i,
  );
});
