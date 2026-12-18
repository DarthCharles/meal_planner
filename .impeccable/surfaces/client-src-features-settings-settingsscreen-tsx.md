---
version: 1
slug: "client-src-features-settings-settingsscreen-tsx"
primary_target: "client/src/features/settings/SettingsScreen.tsx"
related_targets: ["client/src/features/settings/queries.ts"]
---

# Household screen (AU7)

Mode: Operate. Reference: `.impeccable/mocks/decision/grouped.html`, the
owner's view on a phone, 390 × 844, first viewport only. Code-led; the sketch
is the composition the build matches. Plan: `docs/plans/feature-household-accounts.md`, AU7.

## Direction contract

THESIS: One quiet page in three groups: Details, Members, Your account. The
owner comes to bring 2 to 5 people in and see who has joined; it refuses a
tabbed admin console and a member table.

OWN-WORLD: Comal as it is. Cream ground; raised-cream groups with a full
neutral border, 20px corners and the subtle shadow, rows divided by hairlines.
Names in Fraunces 400; DM Sans for everything else through Greda's type
utilities. Badges: Owner dark brown on cream, Member sage, Invited tan.
Terracotta only for actions (Edit, Add a member, Share), destructive red only
for Remove and the danger area: Your account keeps its layout and changes only
color: a destructive border and faint destructive tint (user's call, 2026-12-17). No new colors, fonts, or textures.

STORY: Everyone sees the household, its people, and their own way out. The
owner adds a member by name and email, confirms the email, and gets a
one-time link to share or copy with three steps to pass along; the invited row
then appears. New link, remove, and leave each confirm in words that name the
person or the consequence.

FIRST VIEWPORT: Title and one-line caption; Details with the name row
(**Edit** for the owner) and "New menus cook for **4 people**" in large
Fraunces with − and + steppers at 44px; Members with the owner first and
**Add a member** as the group's last row; Your account with **Leave and
delete account** and its caption, reached on a phone without the nav hiding it.

FORM: One page, three groups; option 1 of the surface roll; seed:4edf06c27bc0c2f8.
Signature interaction: the link screen in a dialog, Share opening the phone's
share sheet, Copy confirming in place.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Boundaries and acceptance

Data from `GET /household` and `GET /settings`; the people count saves on its
own and stays separate from members. Member view drops Edit, Add a member, and
row actions. Invited rows show no expiry. The link is never logged, stored,
cached persistently, or put in the URL. States: loading and error with Try
again for the household; `email_taken`, field errors, and `503` with retry in
the add flow; `member_joined` refreshes the list. Long names and emails wrap
from 320px. English and Spanish. This is an extension of the established
world: DESIGN.md is compared, not rewritten.

## Dialogs direction

Chosen in a second concept round (2026-12-17) because the shipped dialogs
carried too much text: "Action sheets", the dealt lead of
seed:c0515b9931956fe1. Sketch: `.impeccable/mocks/decision/dialogs-sheets.html`.
Every Household dialog is a short sheet: a Fraunces title that names the
action, one line at most, and full-width stacked buttons (primary or
destructive first, a ghost Cancel or Done last). Add a member asks for name
and email, and its button reads "Add Diego · diego@example.test", so the
address is confirmed on the button. The link sheet shows no URL: Share link,
Copy link, and one caption (shown once; anyone with it can set the
password). The three handoff steps travel inside the shared or copied
message. Remove and Leave: one sentence and a destructive full-width button.
