import { createContext, type PropsWithChildren, useCallback, useEffect, useRef } from "react";

import { useAuth0 } from "@auth0/auth0-react";

import { getSignInRequired, requireSignIn, subscribeToSignInRequired } from "../api";
import { queryClient } from "../queryClient";

export const SignOutContext = createContext<(() => void) | null>(null);

export function SignOutProvider({ children }: PropsWithChildren) {
  const { logout } = useAuth0();
  const channel = useRef<BroadcastChannel | null>(null);
  const signingOut = useRef(false);
  const cleanup = useRef<Promise<void>>();

  const clearSessionData = useCallback(() => {
    cleanup.current ??= queryClient.cancelQueries().then(() => queryClient.clear());
    return cleanup.current;
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeToSignInRequired(() => void clearSessionData());
    if (getSignInRequired()) void clearSessionData();
    return unsubscribe;
  }, [clearSessionData]);

  const signOut = useCallback(
    async (initiatedHere: boolean) => {
      if (signingOut.current) return;
      signingOut.current = true;

      // Closing the route gate unmounts editors and discards their in-memory drafts.
      requireSignIn();
      if (initiatedHere) channel.current?.postMessage("sign-out");
      await clearSessionData();

      if (initiatedHere) {
        await logout({ logoutParams: { returnTo: window.location.origin } });
      } else {
        await logout({ openUrl: false });
      }
    },
    [clearSessionData, logout],
  );

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const sessionChannel = new BroadcastChannel("comal.auth");
    channel.current = sessionChannel;
    sessionChannel.onmessage = (event: MessageEvent<unknown>) => {
      if (event.data === "sign-out") void signOut(false);
    };
    return () => {
      channel.current = null;
      sessionChannel.close();
    };
  }, [signOut]);

  return (
    <SignOutContext.Provider value={() => void signOut(true)}>{children}</SignOutContext.Provider>
  );
}
