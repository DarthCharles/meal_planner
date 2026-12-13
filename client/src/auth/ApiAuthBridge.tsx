import { type PropsWithChildren, useCallback, useEffect, useState } from "react";

import { useAuth0 } from "@auth0/auth0-react";

import { registerAccessTokenGetter } from "../api";

export function ApiAuthBridge({ children }: PropsWithChildren) {
  const { getAccessTokenSilently, isLoading } = useAuth0();
  const getAccessToken = useCallback<Parameters<typeof registerAccessTokenGetter>[0]>(
    (options) => getAccessTokenSilently(options),
    [getAccessTokenSilently],
  );
  const [registeredGetter, setRegisteredGetter] = useState<typeof getAccessToken>();

  useEffect(() => {
    if (isLoading) return;
    registerAccessTokenGetter(getAccessToken);
    setRegisteredGetter(() => getAccessToken);
  }, [getAccessToken, isLoading]);

  if (isLoading || registeredGetter !== getAccessToken) return null;

  return children;
}
