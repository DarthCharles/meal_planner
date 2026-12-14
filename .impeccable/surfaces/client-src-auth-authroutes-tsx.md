---
version: 1
slug: "client-src-auth-authroutes-tsx"
primary_target: "client/src/auth/AuthRoutes.tsx"
related_targets: ["client/src/auth/SignInPage.tsx"]
---

# Comal sign-in

**Mode** Operate. **Scope** Signed-out entry and its states. **Audience** Primarily returning household members, plus first-time and invited visitors.

**Constraints** Keep the existing Auth0 handoff and return path. Support EN/ES and widths from 320 px. Light only, like the rest of the app. Treat the ticket artwork and copy as decorative and expose the status to assistive technology. Returning’s receipt monospace and torn edge are an approved exception to the shopping-list-only rule. Record the exception in `DESIGN.md` at finish.

**States** Default, redirecting, offline, sign-in failed or Auth0 unavailable, and insecure origin. On insecure origins, use Welcome and show `auth.insecure_origin` as an alert in the status slot. The alert is the only content in the action area.

## Direction contract

**THESIS** A terracotta welcome before this device’s first successful sign-in and a familiar shopping receipt afterward give the same one-tap gate two recognizable entrances.

**OWN-WORLD** Comal’s Greda theme supplies clay, cream and the existing flower. Fraunces carries the wordmark, DM Sans the controls, and receipt monospace the torn paper.

**STORY** Recognize Comal, choose a language, and continue through Auth0. Returning prints status on the ticket. Welcome places status above the action. Both reserve space for it.

**FIRST VIEWPORT** At 390 × 844, Welcome anchors a large flower and wordmark low in the upper 58% terracotta field, with its welcome line below. Returning places compact branding top left, a centered shopping-list ticket whose three sample products strike through in a slow loop (static under reduced motion) and a Fraunces line below. Both put EN/ES top right. On supported origins, the full-width action sits in the thumb zone with the Auth0 caption below. From 901 px, two full-height columns: Welcome's field or Returning's tan panel with the ticket on the left, EN/ES and the centered action group on the right.

**FORM** D5 pairs Welcome (“Campo de barro”) with Returning (“The ticket”), `seed:810ea19c5e892763`.

**FINISH** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
