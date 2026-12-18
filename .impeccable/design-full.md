---
name: Comal
description: Mexican cazuelas de barro expressed through clay colors, clear typography, and generous corners.
colors:
  terracotta: "hsl(18 68% 31%)"
  terracotta-hover: "hsl(18 68% 28%)"
  warm-cream: "hsl(32 32% 94%)"
  raised-cream: "hsl(32 38% 97%)"
  warm-tan: "hsl(32 26% 88%)"
  secondary-control: "hsl(32 22% 86%)"
  garden-sage: "hsl(90 20.40816% 80.78431%)"
  clay-interaction: "hsl(18 44% 84%)"
  dark-brown: "hsl(26 20% 16%)"
  secondary-text: "hsl(28 13% 27%)"
  muted-text: "hsl(28 12% 31%)"
  field-border: "hsl(30 14% 39%)"
  destructive: "hsl(6.512 57.848% 35%)"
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
    textColor: "{colors.dark-brown}"
    rounded: "{rounded.md}"
    height: "36px"
    padding: "8px 16px"
  button-outline:
    backgroundColor: "{colors.warm-cream}"
    textColor: "{colors.dark-brown}"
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
    textColor: "{colors.dark-brown}"
    rounded: "{rounded.day-card}"
    padding: "8px 12px"
  meal-row:
    backgroundColor: "{colors.raised-cream}"
    rounded: "{rounded.lg}"
    padding: "8px 12px"
---

# Design System: Comal

## Overview

**Creative North Star: "The Everyday Kitchen"**

Comal takes its warmth from Mexican cazuelas de barro: glazed clay cookware,
copper-brown surfaces, burnt-orange highlights, dark fired edges, and cream
painted details. Warm ivory backgrounds and near-white raised surfaces pair with
terracotta actions and sage category accents. The neutrals run from pale tan
stone supporting surfaces to warm charcoal text, with subdued borders and
secondary controls. A soft tan undertone keeps the foundation earthy while the
lighter surfaces keep it from reading brown. Hover and focus fills use a warmer,
more saturated clay tint.

DM Sans keeps text and controls clear; Fraunces and generous corners give the
interface its handmade character. Color and typography carry the cazuela
reference, never decorative texture. Components are **tactile and confident**.

Greda (`@darthcharles/greda`) owns the Comal theme and its semantic roles. The
app applies it with `data-theme="comal"` and `data-color-scheme="light"` on
`<html>`. Frontmatter records the resolved light values for reference; code uses
Greda's semantic utilities, never these values directly.

**Key Characteristics:**

- Mexican glazed clay cookware expressed through color and typography, without decorative textures.
- Terracotta actions, warm ivory foundations, near-white raised surfaces, and Garden Sage category accents.
- Pale tan stone supporting surfaces, warm charcoal text, and subdued boundaries.
- Clear DM Sans text and controls, Fraunces headings, and generous handmade corners.
- Labeled, noninteractive meal-time badges that keep their fill on hover.
- A supermarket receipt reserved for the shopping list, with one exception: the
  returning sign-in screen shows a small sample receipt.

## Colors

Warm clay, cream, brown, and sage, applied through Greda's semantic roles.

### Primary

- **Terracotta**: primary actions, action links, keyboard focus, the logo tile,
  selected language and current navigation destination, and today's card border.
  Its darker hover value belongs to primary controls.
- **Clay Interaction**: hover and focus fills on outline, ghost, and row controls.

### Secondary

- **Warm Tan**: secondary surfaces, lunch badges, and neutral notices.
- **Secondary Control**: secondary button fills, distinct from the secondary surface.

### Tertiary

- **Garden Sage**: breakfast badges and the pressed state of filter and day toggles.

### Neutral

- **Warm Cream**: page background, and text on dinner badges and primary actions.
- **Raised Cream**: heroes, cards, rows, popovers, dialogs, search inputs, the
  editing bar, and receipt paper.
- **Dark Brown**: main text and dinner badge fills. Secondary and muted brown
  carry supporting text.
- **Field Border**: field outlines, card borders, and separators.
- **Destructive**: validation errors and destructive actions.

### Dark Scheme

Greda's Comal theme also defines a dark scheme, selected with
`data-color-scheme="dark"` on the same element as `data-theme="comal"`: warm
charcoal surfaces, lighter copper actions, and deep olive tertiary surfaces.
Primary hover becomes a lighter copper instead of a darker terracotta. Text and
border roles rebind with the scheme, so components must use scheme-aware
utilities rather than the light values in the frontmatter.

**The Semantic Role Rule.** Background, text, and border roles are independent: Greda's primary background is Terracotta, while primary text and borders are neutral. Use the action text and border roles for Terracotta emphasis.

**The Labeled Category Rule.** Breakfast uses sage and lunch tan, both with secondary brown text; dinner reverses to a dark brown fill with cream text (`bg-foreground text-background`). Other meal types use the primary surface. Every badge keeps its text label. Category fills do not change on hover and do not stand in for selected-control styling.

## Typography

**Display Font:** Fraunces, with serif fallback.
**Body Font:** DM Sans, with sans-serif fallback.
**Label/Mono Font:** DM Sans for labels; the system monospace stack for the receipt.

The serif gives identity to screen titles, dates, and day names; the sans keeps
instructions, meal names, and controls direct. The app loads Fraunces 600 and 700
and DM Sans 400, 500, 600, and 700.

### Hierarchy

- **Headline** (Fraunces 600, 32px, -0.04em): screen titles such as My Meals and
  Saved Menus. Home's section titles use 28px, and Today's heading 28px rising
  to 36px from tablet width. The wordmark uses Fraunces 700 at 24px, 27px from tablet.
- **Title** (Fraunces 600): day names on weekly cards (23px).
- **Body** (DM Sans 400, 16px): field values, meal names, and running text. Field
  values stay at body size on every viewport.
- **Label** (DM Sans 500, 14px): field and group labels, and control text.
- **Caption** (DM Sans 400, 12px): hints, optional markers, validation messages,
  metadata, and meal-time labels.
- **Eyebrow** (DM Sans 700, 10px, uppercase, 0.13em): small kickers above dialog
  and page titles.
- **Receipt** (monospace, 14px, relaxed leading): the shopping receipt and the
  returning sign-in ticket only.
  Quantities use tabular numerals.

**The Greda Type Rule.** Apply Greda's typography utilities directly: `text-label` for labels, `text-body` for field values, and `text-caption` for supporting text, instead of composing sizes by hand.

**The One Receipt Rule.** The receipt's monospace, dashed rules, and torn edge belong to the shopping list. The returning sign-in ticket is the one approved exception; no other surface borrows them.

## Layout

The app is mobile-first, supports a minimum width of 320px, and centers in a
1240px shell with 16px side padding, 24px from tablet width. The header is 70px
tall, 86px from tablet width; pages below Home start 12px under it.

Breakpoints are **tablet** (641px), **desktop** (760px), and **wide** (901px).
Spacing uses Greda's named scale from `3xs` (2px) to `3xl` (64px): `gap-xs`
(8px) inside compact groups, `gap-sm` (12px) between related controls, and
`gap-md` (16px) or `gap-lg` (24px) between groups.

- **Collections.** My Meals and My Ingredients are single-column lists under a
  shared header: a 32px title with the Add action below it on phones and beside
  it from tablet width, then a full-width search field and, for meals, the
  meal-time filters.
- **Home.** Today's hero stacks its meals below wide width and shows them in
  three equal columns from 901px.
- **Saved Menus.** Below desktop width, one column shows the selected week with a
  Change week control; from desktop width, the week list sits in a 260px column
  beside it.
- **Editors.** Recipe and ingredient editors are full pages in the same centered
  container, with no narrower width of their own.
- **Sign-in.** Welcome and Returning share one frame, light scheme only. On
  phones the column is at most 448px: brand mark and Fraunces wordmark top
  left, the pill-shaped EN/ES toggle top right, the artifact centered below,
  a Fraunces line under it (24px), and the full-width action with its Auth0
  caption in the thumb zone. From 901px the page splits into two full-height
  columns: a warm tan panel with 30px corners holds the brand and artifact on
  the left, and the right column centers the line (34px, semibold,
  left-aligned) and the action group at most 400px wide, with EN/ES at the top
  right of the page. Space for status messages is reserved so they never
  shift the action.
- **Touch.** Interactive targets are at least 44px tall. Translated labels and
  long names wrap rather than truncate.

## Elevation & Depth

Depth comes mostly from tonal grouping: raised cream surfaces on a warm cream
page. Shadows are reserved for elements that float or need to read as objects.

### Shadow Vocabulary

- **Subtle** (`0 1px 2px hsl(var(--base-black) / 0.08)`): day cards and supporting controls.
- **Raised** (`0 8px 24px hsl(var(--base-black) / 0.12)`): primary buttons and receipt paper.
- **Dialog** (`0 24px 70px hsl(var(--base-black) / 0.24)`): dialogs and drawers.

**The Today Border Rule.** Today's day card uses the action-colored border and keeps the same raised cream fill and subtle shadow as the other day cards, which use the neutral border.

**The Danger Area Rule.** A destructive area, such as the Household screen's Your account group, keeps the layout of the groups around it and changes only color: a softened destructive border (`border-destructive/35`) and a faint destructive tint (`bg-destructive/5`), with its action in destructive text.

## Shapes

Corners are generous and soft. Controls use Greda's medium radius (12px), and
the app sets Greda's large radius to the same 12px; do not reintroduce the
theme's default 24px large radius. Form fields use 10px corners.

Day cards use 20px corners, heroes 30px, dialogs 24px, and meal-time badges a
compact 5px. Filter and day toggles keep the standard button shape. Collection
lists round only their outer corners (12px), with straight separators between rows.

The logo is a 44px Terracotta tile rotated -6°, with 12px corners except a 4px
lower-left corner; the flower inside counter-rotates to stay upright. Receipt
paper is square, with a torn lower edge.

## Components

### Buttons

Tactile and confident, using Greda's `Button` directly. Default buttons are 36px
tall; touch-critical actions (navigation, toggles, retry, and form actions) use
a 44px minimum. Primary buttons darken on hover; secondary buttons use the
secondary-control fill; outline and ghost buttons take the clay interaction fill
on hover; link buttons use action text and underline on hover. Focus keeps
Greda's ring. Disabled buttons drop to 65% opacity with a waiting cursor.

### Chips

Meal-time badges are noninteractive labels using the category colors above,
shown on Today's hero rows and in recipe previews. Filters and preferred-day
choices are separate outline toggles that take the sage tertiary fill when
pressed, with `aria-pressed`. Do not turn badges into selection controls.

### Cards / Containers

- **Day cards:** raised cream, 20px corners, subtle shadow, neutral border
  (action border for today), 8px by 12px padding growing to 12px by 16px from tablet width.
- **Hero:** raised cream with 30px corners and no shadow or illustration.
- **Collection lists:** raised cream rows divided by borders inside one rounded list.
- **Notices:** muted fill, 10px corners, compact text.

### Inputs / Fields

Fields use Greda's border and focus ring, 10px corners, a 44px height, and
body-size values. Search fields use the raised cream fill. Labels sit above
fields; errors appear as caption text beside the field they describe, and
invalid fields take the destructive border. Selects and comboboxes inside a
dialog render in that dialog's layer.

### Navigation

The header holds the logo and wordmark, linking home, and a **Menu** button. Menu
opens navigation, **Add a meal**, and the language choice: as a bottom drawer
below 641px and as an anchored popover from 641px. The current destination and
the selected language use primary buttons; the other choices are ghost buttons.
Navigation items are links with active-page semantics; actions are buttons.

### Meal Rows

Meal rows are full-width ghost buttons on raised cream with the clay interaction
fill on hover, a caption-size meal-time label above a wrapping body-size meal
name, and a 16px chevron. Weekly rows are at least 57px tall, 67px from tablet
width. On Today's hero, rows sit directly on the hero with a meal-time badge
instead of the plain label, reaching 88px tall in the three-column layout.

In menu editing, each row gains a swap grip and a Replace control, and a fixed
editing bar spans the bottom of the screen on raised cream above a top border.
Selected and target rows are marked with an outline, not color alone.

### Dialogs and Previews

Recipe and ingredient previews open in Greda's `Drawer` below 760px, with a
drag handle, and in Greda's centered `Dialog` from 760px. One preview shows at a
time; Back moves through previews and Close dismisses them all. Previews never
stack, and full editing happens on editor pages, not in dialogs. An eyebrow can
sit above a dialog title; the close control is a 44px round icon button.

### Sign-in Compositions

The signed-out screen shows one of two decorative artifacts from the app itself,
both hidden from assistive technology, in the shared frame described in Layout.
The action is a large primary button (52px minimum, body-size semibold text)
that shows a spinner while redirecting and is disabled offline.

- **Welcome** (before this device's first sign-in) shows a still fan of three
  menu day cards (today in front; tomorrow shifted right and rotated 10°
  behind it, the day after shifted left and rotated −10°, slightly scaled
  down), drawn as the weekly menu draws them: raised
  cream, 20px corners, subtle shadow, a Fraunces 23px weekday title with Today
  and the date as a muted caption, and sample breakfast, lunch, and dinner
  dishes under the colored meal-type labels (sage, tan, dark brown) in 57px
  rows. Only today's card carries the action-colored border. Status appears
  above the action.
- **Returning** (after a sign-in on this device) shows the shopping receipt
  ticket, the approved exception to The One Receipt Rule: the same paper,
  monospace, dashed rules, raised shadow, and torn edge (`ReceiptTear`),
  holding three sample products that strike through in a slow loop and stay
  struck, without motion, under reduced motion. Status prints on the ticket.

### Shopping Receipt

The receipt is the list's one paper surface: raised cream, monospace 14px text,
a raised shadow, square corners, and a torn lower edge. Dashed rules separate
the header, categories, and footer, and dotted-style leaders join each product
to its right-aligned amount. Categories flow in one column, two from 760px, and
three from 1100px, and each category stays in one piece.

The header shows the week and the people count, with the people control behind
an **Adjust** disclosure. Once shopping starts, checkboxes and a progress count
appear, and the progress stays pinned at the top while scrolling. Each checkbox
has a 44px-wide target. Checked rows stay in place, struck through with the
amount still visible; a failed check shows its retry beside the row. Rows hold
only the product, an optional amount, and the checkbox.

### Loading and Feedback

Skeletons use the muted-to-background gradient with a 1.4s shimmer that stops
under reduced motion; they are hidden from assistive technology and loading is
announced once. Errors keep their retry action next to the affected content,
and refresh errors keep the last loaded content visible.

## Do's and Don'ts

### Do:

- **Do** import Greda primitives directly and use its Comal semantic roles.
- **Do** apply Greda's typography utilities directly: `text-label` for labels, `text-body` for field values, and `text-caption` for hints, optional markers, and validation messages.
- **Do** preserve the mobile-first layout and allow translated labels and names to wrap.
- **Do** retain labeled categories, visible keyboard focus, and explicit field errors.
- **Do** use Fraunces for headings and DM Sans for general text and controls.
- **Do** keep supporting text and field boundaries readable in both color schemes.
- **Do** keep the receipt's monospace and torn-paper treatment within shopping lists; the returning sign-in ticket is the one approved exception.

### Don't:

- **Don't** copy this palette into a second application theme or add UI colors without discussion.
- **Don't** confuse neutral primary text and borders with action-colored emphasis.
- **Don't** change category badge fills on hover or rely on category color alone.
- **Don't** add decorative textures to convey the cazuela reference; use color and typography.
- **Don't** add a decorative illustration to the menu hero.
- **Don't** stack previews or put the main recipe and ingredient editors in dialogs.
- **Don't** override Greda behavior in the app before investigating the library.

Sources: `client/src/styles.css`,
`client/node_modules/@darthcharles/greda/dist/tailwind.css`, and
`client/node_modules/@darthcharles/greda/dist/themes/comal.css`.
