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

function glyphFor(amount: number) {
  const whole = Math.floor(amount);
  const match = Object.entries(fractions).find(
    ([, [numerator, denominator]]) => Math.abs(amount - whole - numerator / denominator) < 5e-7,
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

/** A shopping amount (a decimal string) with its unit, such as `1.5 kg` or `2 cans`. */
export function formatAmount(quantity: string, unit: string, packageName?: string | null) {
  const amount = Number(quantity);
  const number = new Intl.NumberFormat(formatLocale(), { maximumFractionDigits: 3 }).format(amount);
  return `${number} ${unitLabel(unit, amount, packageName)}`;
}
