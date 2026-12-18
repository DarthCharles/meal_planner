import type { Locale } from "../i18n";

export function auth0Locale(locale: Locale): string {
  return locale === "es" ? "es-419 es" : "en";
}
