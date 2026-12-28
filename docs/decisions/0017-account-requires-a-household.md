# 0017. A Comal account exists only inside a household

[Decision records](README.md)

**Status: superseded by [0018](0018-every-new-login-gets-its-own-household.md).**

## Context

Comal is in a closed beta. Anyone can find the site, but only invited people
should get in, and every recipe and menu belongs to a household.

## Decision

A Comal account is a user with a household membership, and each person belongs
to one household. An owner creates the account by adding a member; there is no
sign-up form and no route that creates a household. Rails never creates a user
from an Auth0 login.

Leaving a household and deleting the account are therefore one action,
[`DELETE /me`](../reference/api.md#delete-me).

Not chosen: open sign-up, which waits until after the beta.

## Consequences

- An Auth0 login without a Comal account is refused.
- Someone who leaves can return only if an owner adds them again.
- The first owner of a household is set by hand.
- Opening sign-up needs a way to create a household, and rate limits in Rails.
