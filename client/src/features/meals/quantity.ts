import { formatLocale, unitLabel } from "../../i18n";

const fractions: Record<string, [number, number]> = {
  "½": [1, 2],
  "⅓": [1, 3],
  "⅔": [2, 3],
  "¼": [1, 4],
  "¾": [3, 4],
  "⅕": [1, 5],
  "⅖": [2, 5],
  "⅗": [3, 5],
  "⅘": [4, 5],
  "⅙": [1, 6],
  "⅚": [5, 6],
  "⅛": [1, 8],
  "⅜": [3, 8],
  "⅝": [5, 8],
  "⅞": [7, 8],
};
const glyphs = Object.keys(fractions).join("");
const glyphPattern = new RegExp(`^(?:(\\d+)\\s*)?([${glyphs}])$`);
const fractionPattern = /^(?:(\d+)\s+)?(\d+)\/(\d+)$/;
const decimalPattern = /^(?:\d+(?:\.\d{0,6})?|\.\d{1,6})$/;
const MAX_QUANTITY = 1_000_000;
const MAX_DENOMINATOR = 1000;

/**
 * Reads a quantity as the API accepts it: a number with up to six decimal places,
 * a fraction or mixed number (`1/2`, `1 1/2`), or a fraction character alone or
 * after a whole number (`½`, `1½`). Anything else is `NaN`.
 */
export function parseQuantity(value: string): number {
  const text = value.trim();
  const glyph = text.match(glyphPattern);
  if (glyph) {
    const [numerator, denominator] = fractions[glyph[2]];
    return Number(glyph[1] ?? 0) + numerator / denominator;
  }
  const fraction = text.match(fractionPattern);
  if (fraction) {
    const denominator = Number(fraction[3]);
    if (denominator === 0 || denominator > MAX_DENOMINATOR) return NaN;
    return Number(fraction[1] ?? 0) + Number(fraction[2]) / denominator;
  }
  return decimalPattern.test(text) ? Number(text) : NaN;
}

export function validQuantity(value: string) {
  const amount = parseQuantity(value);
  return Number.isFinite(amount) && amount > 0 && amount <= MAX_QUANTITY;
}

// Units measured in kitchen fractions rather than decimals.
const fractionalUnits = new Set(["piece", "cup", "teaspoon", "tablespoon", "package"]);

function glyphFor(amount: number, tolerance = 5e-7) {
  const whole = Math.floor(amount);
  const match = Object.entries(fractions).find(
    ([, [numerator, denominator]]) =>
      Math.abs(amount - whole - numerator / denominator) < tolerance,
  );
  return match && `${whole || ""}${match[0]}`;
}

/**
 * A recipe quantity as the API returns it (`"2"`, `"0.125"`, `"1/3"`) in kitchen form:
 * fractions become characters such as `⅓`, and so do decimals of fractional units.
 */
function kitchenQuantity(value: string, unit: string) {
  const amount = parseQuantity(value);
  if (!Number.isFinite(amount)) return;
  if (value.includes("/") || fractionalUnits.has(unit)) return glyphFor(amount);
}

/** The text a recipe form starts with for a saved quantity. */
export function recipeQuantityDraft(value: string, unit: string) {
  return kitchenQuantity(value, unit) ?? value;
}

export function formatRecipeQuantity(value: string, unit: string) {
  const kitchen = kitchenQuantity(value, unit);
  if (kitchen) return kitchen;
  if (value.includes("/")) return value;
  return new Intl.NumberFormat(formatLocale(), { maximumFractionDigits: 6 }).format(
    parseQuantity(value),
  );
}

/** A recipe amount with its unit, such as `⅓ cup` or `2 cans`; up to one reads as singular. */
export function formatRecipeAmount(value: string, unit: string, packageName?: string | null) {
  const amount = parseQuantity(value);
  const count = amount > 0 && amount <= 1 ? 1 : amount;
  return `${formatRecipeQuantity(value, unit)} ${unitLabel(unit, count, packageName)}`;
}

/**
 * A shopping amount (a decimal string of up to three places) with its unit, such as
 * `1.5 kg`, `2 cans`, or `⅓ cup`; up to one reads as singular.
 */
export function formatAmount(quantity: string, unit: string, packageName?: string | null) {
  const amount = Number(quantity);
  // Half of the last decimal place: the API writes ⅓ as 0.333.
  const number =
    (fractionalUnits.has(unit) && glyphFor(amount, 5e-4)) ||
    new Intl.NumberFormat(formatLocale(), { maximumFractionDigits: 3 }).format(amount);
  return `${number} ${unitLabel(unit, amount <= 1 ? 1 : amount, packageName)}`;
}

/** Returns the next editable amount, or undefined when a step would leave the valid range. */
export function stepQuantity(value: string, unit: string, direction: -1 | 1) {
  const text = value.trim();
  const amount = text ? parseQuantity(text) : 0;
  if (text && !validQuantity(text)) return;

  const denominator = unit === "cup" ? 4 : unit === "kg" || unit === "l" ? 10 : 1;
  const step = unit === "g" || unit === "ml" ? 50 : 1 / denominator;
  const next = amount + step * direction;
  if (next <= 0 || next > MAX_QUANTITY) return;

  if (fractionalUnits.has(unit)) {
    const fraction = text.match(fractionPattern);
    const glyph = text.match(glyphPattern);
    const display = glyphFor(next);
    if (display) return display;

    // Preserve typed fractions exactly when their new denominator fits the API.
    const sourceDenominator = fraction ? Number(fraction[3]) : glyph ? fractions[glyph[2]][1] : 0;
    if (sourceDenominator && !Number.isInteger(next)) {
      const common = sourceDenominator * denominator;
      const numerator = Math.round(next * common);
      let divisor = common;
      let remainder = numerator % common;
      while (remainder) [divisor, remainder] = [remainder, divisor % remainder];
      if (common / divisor <= MAX_DENOMINATOR) return `${numerator / divisor}/${common / divisor}`;
    }
  }

  const decimal = String(Number(next.toFixed(6)));
  return validQuantity(decimal) ? decimal : undefined;
}
