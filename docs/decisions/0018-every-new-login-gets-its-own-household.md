# 0018. Every new login gets its own household

[Decision records](README.md)

**Status: accepted.**

## Context

Creating a login for someone in the closed beta required the operator to
create a household and its owner by hand in Comal. A first sign-in can set up
an empty household and let that person start using Comal immediately.

## Decision

The first sign-in with a new Auth0 login and an unused email creates an
account and household together. That person becomes the owner. An owner's
invitation already creates a membership, so the invitee signs in to that
household. A Comal account always belongs to exactly one household. Leaving
it and deleting the account are one action.

Public sign-up stays closed. Auth0 enables only the database connection for
Comal, with **Disable Sign Ups** turned on. Together these settings limit
access to people the operator or a household owner has added while Comal is
in beta. This stage accepts unverified email claims because logins are
provisioned by the operator or an owner. Public sign-up will require email
verification and limits on household creation.

## Consequences

- A login created in the Auth0 dashboard is enough to give someone a household.
- Owners can invite people with unused emails. An email already in use cannot
  create another account or join a second household.
- The [sign-in callback](../reference/api.md#get-authcallback) owns account
  creation and preserves the permissions of existing memberships.
