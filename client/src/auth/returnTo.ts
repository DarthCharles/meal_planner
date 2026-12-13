export function safeReturnTo(value: unknown, origin: string): string {
  if (typeof value !== "string" || !value.startsWith("/")) return "/";

  const [pathname] = value.split(/[?#]/, 1);
  if (pathname.startsWith("//") || /[\\\t\n\r]/.test(pathname)) return "/";

  const url = new URL(value, origin);
  if (url.origin !== origin || url.pathname.startsWith("//")) return "/";

  return value;
}
