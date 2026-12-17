import { createContext, type PropsWithChildren, useCallback, useEffect, useRef } from "react";

import { useAuth0 } from "@auth0/auth0-react";

import { getSessionBlock, requireSignIn, subscribeToSessionBlock } from "../api";
import { queryClient } from "../queryClient";

export const SignOutContext = createContext<(() => Promise<void>) | null>(null);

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
    const unsubscribe = subscribeToSessionBlock(() => void clearSessionData());
    if (getSessionBlock()) void clearSessionData();
    return unsubscribe;
  }, [clearSessionData]);

  const signOut = useCallback(
    async (initiatedHere: boolean) => {
      if (signingOut.current) return;
      signingOut.current = true;

      try {
        // The account gate is already closed and can show pending sign-out until Auth0 leaves.
        if (!getSessionBlock()) requireSignIn();
        if (initiatedHere) channel.current?.postMessage("sign-out");
        await clearSessionData();

        if (initiatedHere) {
          await logout({ logoutParams: { returnTo: window.location.origin } });
        } else {
          await logout({ openUrl: false });
        }
      } catch (error) {
        signingOut.current = false;
        throw error;
      }
    },
    [clearSessionData, logout],
  );

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const sessionChannel = new BroadcastChannel("comal.auth");
    channel.current = sessionChannel;
    sessionChannel.onmessage = (event: MessageEvent<unknown>) => {
      if (event.data === "sign-out") void signOut(false).catch(() => undefined);
    };
    return () => {
      channel.current = null;
      sessionChannel.close();
    };
  }, [signOut]);

  return <SignOutContext.Provider value={() => signOut(true)}>{children}</SignOutContext.Provider>;
}
