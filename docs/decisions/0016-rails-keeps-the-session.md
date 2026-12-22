# 0016. Rails keeps the session, not the browser

[Decision records](README.md)

**Status: accepted.**

## Context

The client used Auth0's browser SDK and kept its access token in the page's
memory. A refresh lost the token, and Auth0 could not restore it silently in
browsers that block third-party cookies, so people had to sign in again.

## Decision

Rails signs people in through Auth0, stores the session in PostgreSQL, and
gives the browser an `HttpOnly` cookie. The client and the API share one
origin in every environment.

Not chosen: rotating refresh tokens in `localStorage`. They survive a refresh,
but any script on the page can read them, and signing out could not revoke a
copied access token before it expired.

Rails verifies the ID token itself. Not chosen: `omniauth-auth0`, because
version 3.2 needs `jwt` 2 while Comal uses `jwt` 3, and it adds a second session layer.

`SameSite=Strict` and an exact `Origin` check stop other sites from changing
data. Not chosen: a CSRF token, which would need its own request and storage.

## Consequences

- People stay signed in until two weeks pass without a visit.
- No Auth0 or session token is readable from JavaScript, and removing a member
  ends their access on the next request.
- Each request reads the session from the database.
- Auth0 does not tell Rails about a password change, so a reset does not end
  existing sessions.
- The client cannot be served from a different origin than the API. See
  [Authentication](../reference/api.md#authentication).
