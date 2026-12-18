---
name: Comal
description: Mexican cazuelas de barro expressed through clay colors, clear typography, and generous corners.
colors:
  terracotta: "hsl(13 64% 37%)"
  terracotta-hover: "hsl(13 64% 32%)"
  warm-cream: "hsl(40 33% 95%)"
  raised-cream: "hsl(42 40% 98%)"
  warm-tan: "hsl(40 22% 89%)"
  secondary-control: "hsl(40 18% 87%)"
  garden-sage: "hsl(92 22% 81%)"
  clay-interaction: "hsl(13 48% 88%)"
  charcoal: "hsl(24 10% 13%)"
  secondary-text: "hsl(28 7% 28%)"
  muted-text: "hsl(30 6% 33%)"
  field-border: "hsl(34 7% 42%)"
  destructive: "hsl(356 55% 36%)"
typography:
  headline:
    fontFamily: "Fraunces, serif"
    fontSize: "32px"
    fontWeight: 600
    letterSpacing: "-0.04em"
  day-title:
    fontFamily: "Fraunces, serif"
    fontSize: "23px"
    fontWeight: 600
  place-card-name:
    fontFamily: "Fraunces, serif"
    fontSize: "20px"
    fontWeight: 400
  body:
    fontFamily: '"DM Sans", sans-serif'
    fontSize: "1rem"
    fontWeight: 400
  label:
    fontFamily: '"DM Sans", sans-serif'
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.5
  caption:
    fontFamily: '"DM Sans", sans-serif'
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.5
  eyebrow:
    fontFamily: '"DM Sans", sans-serif'
    fontSize: "10px"
    fontWeight: 700
    letterSpacing: "0.13em"
  receipt:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, Courier New, monospace"
    fontSize: "0.875rem"
    lineHeight: 1.625
rounded:
  sm: "0.375rem"
  md: "0.75rem"
  lg: "1.5rem"
  field: "10px"
  day-card: "20px"
  dialog: "24px"
  hero: "30px"
  full: "9999px"
spacing:
  3xs: "0.125rem"
  2xs: "0.25rem"
  xs: "0.5rem"
  sm: "0.75rem"
  md: "1rem"
  lg: "1.5rem"
  xl: "2rem"
  2xl: "3rem"
  3xl: "4rem"
components:
  button-primary:
    backgroundColor: "{colors.terracotta}"
    textColor: "{colors.warm-cream}"
    rounded: "{rounded.md}"
    height: "36px"
    padding: "8px 16px"
    typography: "{typography.label}"
  button-primary-hover:
    backgroundColor: "{colors.terracotta-hover}"
  button-secondary:
    backgroundColor: "{colors.secondary-control}"
    textColor: "{colors.charcoal}"
    rounded: "{rounded.md}"
    height: "36px"
    padding: "8px 16px"
  button-outline:
    backgroundColor: "{colors.warm-cream}"
    textColor: "{colors.charcoal}"
    rounded: "{rounded.md}"
    height: "36px"
    padding: "8px 16px"
  button-ghost:
    backgroundColor: "transparent"
    rounded: "{rounded.md}"
    height: "36px"
    padding: "8px 16px"
  button-link:
    textColor: "{colors.terracotta}"
    backgroundColor: "transparent"
  input-search:
    backgroundColor: "{colors.raised-cream}"
    rounded: "{rounded.md}"
    height: "44px"
    padding: "4px 12px"
  meal-type-breakfast:
    backgroundColor: "{colors.garden-sage}"
    textColor: "{colors.secondary-text}"
    rounded: "5px"
    padding: "4px"
  day-card:
    backgroundColor: "{colors.raised-cream}"
    textColor: "{colors.charcoal}"
    rounded: "{rounded.day-card}"
    padding: "8px 12px"
  meal-row:
    backgroundColor: "{colors.raised-cream}"
    rounded: "{rounded.lg}"
    padding: "8px 12px"
---

# Design System: Comal

<!-- impeccable:design-map -->
Name: Comal
Colors: primary: terracotta hsl(13 64% 37%); secondary: warm-tan hsl(40 22% 89%); tertiary: garden-sage hsl(92 22% 81%); neutral: warm-cream hsl(40 33% 95%) (+9 more in the sidecar)
Fonts: Fraunces (headline, day-title, place-card name at regular 400); DM Sans (body, label, caption, eyebrow); ui-monospace (receipt)
Spacing: 3xs 0.125rem, 2xs 0.25rem, xs 0.5rem, sm 0.75rem, md 1rem, lg 1.5rem, xl 2rem, 2xl 3rem, 3xl 4rem
Radius: sm 0.375rem, md 0.75rem, lg 1.5rem, field 10px, day-card 20px, dialog 24px, hero 30px, full 9999px
North Star: "The Everyday Kitchen"
Rules:
- The Semantic Role Rule. Background, text, and border roles are independent: Greda's primary background is Terracotta, while primary text and borders are neutral.
- The Labeled Category Rule. Breakfast uses sage and lunch tan, both with secondary charcoal text; dinner reverses to a charcoal fill with cream text (`bg-foreground text-background`).
- The Greda Type Rule. Apply Greda's typography utilities directly: `text-label` for labels, `text-body` for field values, and `text-caption` for supporting text, instead of composing sizes by hand.
- The Today Border Rule. Today's day card uses the action-colored border and keeps the same raised cream fill and subtle shadow as the other day cards, which use the neutral border.
- The One Receipt Rule. The receipt's monospace, dashed rules, and torn edge belong to the shopping list. The returning sign-in ticket is the one approved exception; no other surface borrows them.
- The Danger Area Rule. A destructive area, such as the Household screen's Your account group, keeps the layout of the groups around it and changes only color: a softened destructive border (`border-destructive/35`) and a faint destructive tint (`bg-destructive/5`), with its action in destructive text.
Elevation:
- Subtle: 0 1px 2px hsl(var(--base-black) / 0.08)
- Raised: 0 8px 24px hsl(var(--base-black) / 0.12)
- Dialog: 0 24px 70px hsl(var(--base-black) / 0.24)
Don't:
- Don't copy this palette into a second application theme or add UI colors without discussion.
- Don't confuse neutral primary text and borders with action-colored emphasis.
- Don't change category badge fills on hover or rely on category color alone.
- Don't add decorative textures to convey the cazuela reference; use color and typography.
- Don't add a decorative illustration to the menu hero.
- Don't stack previews or put the main recipe and ingredient editors in dialogs.
- Don't override Greda behavior in the app before investigating the library.
Do:
- Do import Greda primitives directly and use its Comal semantic roles.
- (+6 more)
Map: client/src/styles.css
Map: client/node_modules/@darthcharles/greda/dist/tailwind.css
Map: client/node_modules/@darthcharles/greda/dist/themes/comal.css
Full: .impeccable/design-full.md (read a section when you need its detail)
