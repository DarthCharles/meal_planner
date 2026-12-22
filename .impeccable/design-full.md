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
    fontFamily: "Lora, serif"
    fontSize: "28px"
    fontWeight: 600
    letterSpacing: "-0.02em"
  day-title:
    fontFamily: "Lora, serif"
    fontSize: "20px"
    fontWeight: 600
    letterSpacing: "-0.02em"
  body:
    fontFamily: '"Source Sans 3", sans-serif'
    fontSize: "1rem"
    fontWeight: 400
  label:
    fontFamily: '"Source Sans 3", sans-serif'
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.5
  caption:
    fontFamily: '"Source Sans 3", sans-serif'
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.5
  eyebrow:
    fontFamily: '"Source Sans 3", sans-serif'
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
    height: "32px"
    padding: "8px 16px"
    typography: "{typography.label}"
  button-primary-hover:
    backgroundColor: "{colors.terracotta-hover}"
  button-secondary:
    backgroundColor: "{colors.secondary-control}"
    textColor: "{colors.charcoal}"
    rounded: "{rounded.md}"
    height: "32px"
    padding: "8px 16px"
  button-outline:
    backgroundColor: "{colors.warm-cream}"
    textColor: "{colors.charcoal}"
    rounded: "{rounded.md}"
    height: "32px"
    padding: "8px 16px"
  button-ghost:
    backgroundColor: "transparent"
    rounded: "{rounded.md}"
    height: "32px"
    padding: "8px 16px"
  button-link:
    textColor: "{colors.terracotta}"
    backgroundColor: "transparent"
  input-search:
    backgroundColor: "{colors.raised-cream}"
    rounded: "{rounded.md}"
    height: "32px"
    padding: "4px 12px"
  meal-type-breakfast:
    backgroundColor: "{colors.garden-sage}"
    textColor: "{colors.secondary-text}"
    rounded: "{rounded.sm}"
    padding: "4px"
  day-card:
    backgroundColor: "{colors.raised-cream}"
    textColor: "{colors.charcoal}"
    rounded: "{rounded.lg}"
    padding: "8px 12px"
  meal-row:
    backgroundColor: "transparent"
    rounded: "{rounded.md}"
    padding: "8px 16px"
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

Source Sans 3 keeps text and controls clear; Lora headings and generous corners
give the interface its handmade character. Color and rounded shapes carry the cazuela reference,
never decorative texture. Components are **tactile and confident**.

Greda (`@darthcharles/greda`) owns the Comal theme and its semantic roles. The
app applies it with `data-theme="comal"` and `data-color-scheme="light"` on
`<html>`. Frontmatter records the resolved light values for reference; code uses
Greda's semantic utilities, never these values directly.

**Key Characteristics:**

- Mexican glazed clay cookware expressed through color and rounded shapes, without decorative textures.
- Terracotta actions, warm ivory foundations, near-white raised surfaces, and Garden Sage category accents.
- Pale tan stone supporting surfaces, warm charcoal text, and subdued boundaries.
- Clear Source Sans 3 text and controls, Lora headings, and generous handmade corners.
- Labeled, noninteractive meal-time badges that keep their fill on hover.
- A supermarket receipt reserved for the shopping list, with one exception: the
  returning sign-in screen shows a small sample receipt.

## Colors

Warm clay, cream, charcoal, and sage, applied through Greda's semantic roles.

### Primary

- **Terracotta**: primary actions, action links, keyboard focus, the logo tile,
  selected language and current navigation destination.
  Its darker hover value belongs to primary controls.
- **Clay Interaction**: hover and focus fills on secondary, outline, ghost, and
  row controls.

### Secondary

- **Warm Tan**: secondary surfaces, lunch badges, and neutral notices.
- **Secondary Control**: secondary button fills, distinct from the secondary surface.

### Tertiary

- **Garden Sage**: breakfast badges and the pressed state of filter and day toggles.

### Neutral

- **Warm Cream**: page background, and text on dinner badges and primary actions.
- **Raised Cream**: cards, rows, popovers, dialogs, search inputs, the
  editing bar, and receipt paper.
- **Charcoal**: main text and dinner badge fills. Secondary and muted charcoal
  carry supporting text.
- **Field Border**: field outlines, card borders, and separators.
- **Destructive**: validation errors and destructive actions.

### Dark Scheme

Greda's Comal theme also defines a dark scheme, selected with
`data-color-scheme="dark"` on the same element as `data-theme="comal"`: warm
charcoal surfaces, lighter terracotta actions, and deep olive tertiary surfaces.
Primary hover becomes lighter instead of darker. Text and
border roles rebind with the scheme, so components must use scheme-aware
utilities rather than the light values in the frontmatter.

**The Semantic Role Rule.** Background, text, and border roles are independent: Greda's primary background is Terracotta, while primary text and borders are neutral. Use the action text and border roles for Terracotta emphasis.

**The Labeled Category Rule.** Meal-time badges use sage for breakfast and light clay for lunch (`bg-accent`), both with secondary charcoal text. Dinner uses charcoal with cream text (`bg-foreground text-background`). Other meal types use the primary surface. Badges keep their text labels and fills on hover. Home shows meal times as plain muted labels.

## Typography

**Heading Font:** Lora, with serif fallback.
**Body Font:** Source Sans 3, with sans-serif fallback.
**Label/Mono Font:** Source Sans 3 for labels; the system monospace stack for the receipt.

Lora gives screen titles, dates, and day names their voice; Source Sans 3 keeps
instructions, meal names, and controls direct. Heading sizes are fixed at every
viewport width. The app self-hosts both as variable fonts.

### Hierarchy

- **Headline** (`text-title`: Lora 600, 28px, -0.02em): screen titles such as My Meals and
  Saved Menus. Home uses Greda's title role for **This week** and its display
  role for the selected day. The wordmark uses Lora 600 at 24px, 27px from tablet.
- **Title** (`text-subtitle`: Lora 600, 20px, -0.02em): day names on weekly cards,
  section headings, and dialog titles.
- **Body** (Source Sans 3 400, 16px): field values, meal names, and running text. Greda
  sets the size of field values.
- **Label** (Source Sans 3 500, 14px): field and group labels, and control text.
- **Caption** (Source Sans 3 400, 12px): hints, optional markers, validation messages,
  metadata, and meal-time labels.
- **Eyebrow** (Source Sans 3 700, 10px, uppercase, 0.13em): small kickers above dialog
  and page titles.
- **Receipt** (monospace, 14px, relaxed leading): the shopping receipt and the
  returning sign-in ticket only.
  Quantities use tabular numerals.

**The Greda Type Rule.** Apply Greda's typography utilities directly: `text-label` for labels, `text-body` for field values, and `text-caption` for supporting text, instead of composing sizes by hand.

**The One Receipt Rule.** The receipt's monospace, dashed rules, and torn edge belong to the shopping list. The returning sign-in ticket is the one approved exception; no other surface borrows them.

## Layout

The app is mobile-first, supports a minimum width of 320px, and centers in a
1120px shell with 16px side padding, 24px from tablet width and 48px from wide
width. The header is 70px tall, 86px from tablet width; pages below Home start
12px under it.

Breakpoints are **tablet** (641px), **desktop** (760px), and **wide** (901px).
Spacing uses Greda's named scale from `3xs` (2px) to `3xl` (64px): `gap-xs`
(8px) inside compact groups, `gap-sm` (12px) between related controls, and
`gap-md` (16px) or `gap-lg` (24px) between groups.

- **Collections.** My Meals and My Ingredients are single-column lists under a
  shared header: a 28px title with the Add action below it on phones and beside
  it from tablet width, then a full-width search field and, for meals, the
  meal-time filters.
- **Home.** The week header, date ribbon, selected-day card, later-days card,
  and past-days fold appear in that order within the page shell. The fold opens
  a card of earlier days. From wide, selected meals share a row, day groups use
  one column per day up to four or three columns for five or six days, and the
  selected day’s date sits beside its heading.
- **Saved Menus.** Below desktop width, one column shows the selected week with a
  Change week control; from desktop width, the week list sits in a 260px column
  beside it.
- **Editors.** Recipe and ingredient editors are full pages in the same centered
  container, with no narrower width of their own.
- **Sign-in.** Welcome and Returning share one frame, light scheme only. On
  phones the column is at most 448px: brand mark and wordmark top
  left, the EN/ES toggle top right, the artifact centered below,
  a line under it (24px), and the full-width action with its Auth0
  caption in the thumb zone. From 901px the page splits into two full-height
  columns: a warm tan panel with `rounded-xl` corners holds the brand and artifact on
  the left, and the right column centers the line (34px, semibold,
  left-aligned) and the action group at most 400px wide, with EN/ES at the top
  right of the page. Space for status messages is reserved so they never
  shift the action.
- **Touch.** Greda sets control sizes; the app does not enlarge them. Translated labels and
  long names wrap rather than truncate.

## Elevation & Depth

Depth comes mostly from tonal grouping: raised cream surfaces on a warm cream
page. Shadows are reserved for elements that float or need to read as objects.

### Shadow Vocabulary

- **Subtle** (`0 1px 2px hsl(var(--base-black) / 0.08)`): small raised details.
- **Raised** (`0 8px 24px hsl(var(--base-black) / 0.12)`): receipt paper.
- **Dialog** (`0 24px 70px hsl(var(--base-black) / 0.24)`): dialogs and drawers.

**The Danger Area Rule.** A destructive area, such as the Household screen's Your account group, keeps the layout of the groups around it and changes only color: a softened destructive border (`border-destructive/35`) and a faint destructive tint (`bg-destructive/5`), with its action in destructive text.

## Shapes

Corners use Greda's radius tokens, never arbitrary values: `rounded-sm` (6px) for
meal-time labels, `rounded-md` (12px) for controls, fields, and notices, and
`rounded-xl` (24px) for cards. Greda components bring their own radius.

The logo is a 44px Terracotta tile rotated -6°, with 12px corners except a 4px
lower-left corner; the flower inside counter-rotates to stay upright. Receipt
paper is square, with a torn lower edge.

## Components

### Buttons

Tactile and confident, using Greda's `Button` directly, in Greda's sizes: 32px
by default, 28px small, and 48px large. Buttons whose label can wrap grow with
it. Primary buttons darken on hover; secondary buttons use the
secondary-control fill with a neutral border; secondary, outline, and ghost
buttons take the clay interaction fill on hover, and secondary buttons also take
the action border; link buttons use action text and underline on hover. Buttons
have no shadow. Focus keeps Greda's offset ring. Disabled buttons drop to 65%
opacity with a waiting cursor.

### Chips

Meal-time badges are noninteractive labels using the category colors above,
shown in the recipe library and recipe previews. Filters and preferred-day
choices are separate outline toggles that take the sage tertiary fill when
pressed, with `aria-pressed`. Do not turn badges into selection controls.

### Cards / Containers

- **Day cards:** Greda's `Card` uses the secondary border, including for today.
  Home uses one card for the selected day and one for each group of days.
  Saved Menus day cards use 8px by 12px padding, growing to 12px by 16px from
  tablet width.
- **Collection lists:** raised cream rows divided by borders inside one rounded list.
- **Notices:** muted fill, `rounded-md` corners, compact text.

### Inputs / Fields

Fields use Greda's size, typography, border, corners, and offset focus ring, with
no shadow. Labels sit above fields; errors appear as caption text beside the field they describe, and
invalid fields take the destructive border. Selects and comboboxes inside a
dialog render in that dialog's layer.

### Navigation

The header holds the logo and wordmark, linking home, and a **Menu** button. Menu
opens navigation, sign-out, and the language choice: as a bottom drawer
below 641px and as an anchored popover from 641px. The current destination and
the selected language use primary buttons; the other choices are ghost buttons.
Navigation items are links with active-page semantics; actions are buttons.

### Meal Rows

Meal rows are full-width ghost buttons with the clay interaction fill on hover
and wrapping recipe names. Home's selected-day card places a muted meal-time
label above a larger recipe name, with a trailing chevron. The compact day
groups place the label before the recipe name on narrower screens and above
it in wide columns. Hairlines separate the days. Saved Menus places a
caption-size label above the name with a trailing chevron.

In menu editing, each row gains a swap grip and a Replace control, and a fixed
editing bar spans the bottom of the screen on raised cream above a top border.
Selected and target rows are marked with an outline, not color alone.

### Dialogs and Previews

Recipe and ingredient previews open in Greda's `Drawer` below 760px, with a
drag handle, and in Greda's centered `Dialog` from 760px. One preview shows at a
time; Back moves through previews and Close dismisses them all. Previews never
stack, and full editing happens on editor pages, not in dialogs. An eyebrow can
sit above a dialog title; the title uses Greda's dialog
typography and the close control is a ghost icon button.

### Sign-in Compositions

The signed-out screen shows one of two decorative artifacts from the app itself,
both hidden from assistive technology, in the shared frame described in Layout.
The action is a large primary button
that shows a spinner while redirecting and is disabled offline.

- **Welcome** (before this device's first sign-in) shows a still fan of three
  menu day cards (today in front; tomorrow shifted right and rotated 10°
  behind it, the day after shifted left and rotated −10°, slightly scaled
  down), drawn as the weekly menu draws them: raised
  cream in Greda's `Card`, a 20px weekday title with Today
  and the date as a muted caption, and sample breakfast, lunch, and dinner
  dishes under the colored meal-type labels (sage, tan, charcoal) in 57px
  rows. Every card carries the secondary border. Status appears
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
- **Do** use Lora for headings and Source Sans 3 for general text and controls, with `text-title` for screen titles and `text-subtitle` for section headings.
- **Do** keep supporting text and field boundaries readable in both color schemes.
- **Do** keep the receipt's monospace and torn-paper treatment within shopping lists; the returning sign-in ticket is the one approved exception.

### Don't:

- **Don't** copy this palette into a second application theme or add UI colors without discussion.
- **Don't** confuse neutral primary text and borders with action-colored emphasis.
- **Don't** change category badge fills on hover or rely on category color alone.
- **Don't** add decorative textures to convey the cazuela reference; use color and generous corners.
- **Don't** add a decorative illustration to Home's selected-day card.
- **Don't** stack previews or put the main recipe and ingredient editors in dialogs.
- **Don't** override Greda behavior in the app before investigating the library.

Sources: `client/src/styles.css`,
`client/node_modules/@darthcharles/greda/dist/tailwind.css`, and
`client/node_modules/@darthcharles/greda/dist/themes/comal.css`.
