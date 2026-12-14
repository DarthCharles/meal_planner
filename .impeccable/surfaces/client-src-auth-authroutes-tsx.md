---
version: 1
slug: "client-src-auth-authroutes-tsx"
primary_target: "client/src/auth/AuthRoutes.tsx"
related_targets: ["client/src/auth/SignInPage.tsx","client/src/auth/SignInMenuDeck.tsx"]
---

# Comal sign-in

**Mode** Operate. **Scope** Signed-out entry and its states. **Audience** Primarily returning household members, plus first-time and invited visitors.

**Constraints** Keep the existing Auth0 handoff and return path. Support EN/ES and widths from 320 px. Light only, like the rest of the app. Treat the ticket and menu-card artwork and copy as decorative and expose the status to assistive technology. Returning’s receipt monospace and torn edge are an approved exception to the shopping-list-only rule. Record the exception in `DESIGN.md` at finish.

**States** Default, redirecting, offline, sign-in failed or Auth0 unavailable, and insecure origin. On insecure origins, use Welcome and show `auth.insecure_origin` as an alert in the status slot. The alert is the only content in the action area.

## Direction contract

**THESIS** Two artifacts from the same kitchen: before this device’s first sign-in, Welcome fans out the next three days’ menus as the app’s own day cards; afterward, Returning shows the shopping receipt. It refuses a logo-only splash.

**OWN-WORLD** Comal’s Greda theme: cream ground, tan panel from 901 px, the light day card as the menu screen draws it (cream card, action border only on today, neutral border on other days, 20 px radius, subtle shadow, Fraunces weekday title, Today and date caption, DM Sans dish names), with the meal types as the colored category labels (sage breakfast, tan lunch, dark brown dinner). Brand mark and Fraunces wordmark top left.

**STORY** Recognize Comal and what it does (a planned day of meals), choose a language, continue through Auth0. Welcome places status above the action; Returning prints it on the ticket. Both reserve space for it.

**FIRST VIEWPORT** At 390 × 844 both compositions share one frame: compact brand top left, EN/ES top right, the artifact centered below (Welcome: a still fan of three day cards: today in front, tomorrow behind it shifted right and rotated 10°, and the day after shifted left and rotated −10°, both slightly scaled down), a Fraunces line under it, and the full-width action in the thumb zone with the Auth0 caption. From 901 px, two full-height columns: the tan panel with brand and artifact on the left, EN/ES and the centered action group on the right.

**FORM** Welcome “Menú del día” (structure 7 of 7, light day-card fan steer), `seed:c0ba4f226809d417`, paired with Returning (“The ticket”), `seed:810ea19c5e892763`.

**FINISH** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
