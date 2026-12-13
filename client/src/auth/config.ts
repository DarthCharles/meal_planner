import type { Auth0ProviderWithConfigOptions } from "@auth0/auth0-react";

export const authCallbackPath = "/callback";

export const auth0Config: Pick<
  Auth0ProviderWithConfigOptions,
  "domain" | "clientId" | "authorizationParams" | "cacheLocation"
> = {
  domain: import.meta.env.VITE_AUTH0_DOMAIN,
  clientId: import.meta.env.VITE_AUTH0_CLIENT_ID,
  authorizationParams: {
    audience: import.meta.env.VITE_AUTH0_AUDIENCE,
    redirect_uri: new URL(authCallbackPath, window.location.origin).href,
  },
  cacheLocation: "memory",
};
