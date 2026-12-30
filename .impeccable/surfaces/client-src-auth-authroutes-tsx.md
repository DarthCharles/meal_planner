---
version: 1
slug: "client-src-auth-authroutes-tsx"
primary_target: "client/src/auth/AuthRoutes.tsx"
related_targets: ["client/src/auth/SignInPage.tsx"]
---

# Comal sign-in

**Mode** Operate. **Scope** Signed-out entry and its states. **Audience** Everyone who is signed out: household members and invited people, on any device.

**Constraints** Keep the existing Auth0 handoff and return path. Support EN/ES and widths from 320 px, including a phone held sideways. Light only, like the rest of the app. The photo is decorative; the screen stays readable and usable without it, and status is exposed to assistive technology. No animation.

**States** Default, redirecting, offline, and sign-in failed.

## Direction contract

**THESIS** One screen for everyone, about home and eating together: a set table's linen with the flower of sunlight, and one tap to sign in.

**OWN-WORLD** Linen seen from directly above, terracotta tableware at the top, and a seven-spot flower of sunlight on the cloth; no chairs, table edge, or floor. Comal's Greda theme over it. The flower is the logo, so the name appears as "comal" in Lora and Terracotta without the logo tile.

**STORY** Recognize Comal, read what it does (a week of meals and the shopping list for the home), sign in through Auth0, or change the language.

**FIRST VIEWPORT** On phones the photo fills the screen and the content sits at the bottom, centered: name, title, supporting line, status message, full-width action, and the ES and EN text links. From 901 px, and on a phone held sideways, the content is left-aligned at the vertical center and the wide crop keeps the flower to its right.

**FORM** The tablecloth scene chosen over table, stool, and chair variants; the returning ticket was sketched on it and turned down.

**FINISH** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
