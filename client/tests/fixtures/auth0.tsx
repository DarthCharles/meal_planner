import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

type AppState = { returnTo?: string };
type AuthorizationParams = { audience?: string; redirect_uri?: string; ui_locales?: string };
type LogoutOptions = { openUrl?: false; logoutParams?: { returnTo?: string } };
type MockAuth = {
  isLoading: boolean;
  isAuthenticated: boolean;
  user?: { email?: string; name?: string; nickname?: string };
  error?: Error;
  getAccessTokenSilently: (options?: { cacheMode?: string }) => Promise<string>;
  loginWithRedirect: (options: {
    appState: AppState;
    authorizationParams?: AuthorizationParams;
    openUrl?: (url: string) => Promise<void> | void;
  }) => Promise<void>;
  logout: (options?: LogoutOptions) => Promise<void>;
};

declare global {
  interface Window {
    mockAuth0: {
      renewals: number;
      holdRenewal: boolean;
      releaseRenewal?: () => void;
      renewalError?: string;
      holdLogin: boolean;
      authorizeUrl?: string;
      rejectLogin?: () => void;
      holdLogout?: boolean;
      releaseLogout?: () => void;
      rejectLogout?: boolean;
      localLogouts: number;
    };
  }
}

const sessionKey = "mock-auth0-session";
const transactionKey = "mock-auth0-transaction";
const MockAuthContext = createContext<MockAuth | null>(null);
window.mockAuth0 = { renewals: 0, holdRenewal: false, holdLogin: false, localLogouts: 0 };

// Vite substitutes this module for the SDK in every Playwright project.
export function Auth0Provider({
  children,
  domain,
  clientId,
  authorizationParams,
  onRedirectCallback,
  skipRedirectCallback,
}: {
  children: ReactNode;
  domain: string;
  clientId: string;
  authorizationParams: AuthorizationParams & { redirect_uri: string };
  onRedirectCallback?: (appState?: AppState) => void;
  skipRedirectCallback?: boolean;
}) {
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [error, setError] = useState<Error>();
  const [email] = useState(
    () => sessionStorage.getItem("mock-auth0-email") ?? "signed-in@example.test",
  );
  const [name] = useState(() => sessionStorage.getItem("mock-auth0-name") ?? undefined);
  const [nickname] = useState(() => sessionStorage.getItem("mock-auth0-nickname") ?? undefined);
  const didInitialize = useRef(false);
  const token = useRef("initial-token");

  useEffect(() => {
    if (didInitialize.current) return;
    didInitialize.current = true;

    const transaction = sessionStorage.getItem(transactionKey);
    if (!skipRedirectCallback && new URLSearchParams(window.location.search).has("code")) {
      sessionStorage.removeItem(transactionKey);
      if (transaction) {
        onRedirectCallback?.(JSON.parse(transaction));
        sessionStorage.setItem(sessionKey, "signed-in");
        setIsAuthenticated(true);
      } else {
        setError(new Error("Missing mock sign-in transaction"));
      }
    } else if (sessionStorage.getItem(sessionKey) !== "signed-out") {
      setIsAuthenticated(true);
    }
    setIsLoading(false);
  }, [onRedirectCallback, skipRedirectCallback]);

  const getAccessTokenSilently = useCallback<MockAuth["getAccessTokenSilently"]>(
    async (options) => {
      if (sessionStorage.getItem(sessionKey) === "signed-out") {
        throw Object.assign(new Error("Sign-in required"), { error: "login_required" });
      }
      if (options?.cacheMode === "off") {
        const control = window.mockAuth0;
        control.renewals += 1;
        if (control.holdRenewal) {
          await new Promise<void>((resolve) => {
            control.releaseRenewal = resolve;
          });
        }
        if (control.renewalError) {
          throw Object.assign(new Error("Interaction required"), { error: control.renewalError });
        }
        token.current = `renewed-token-${control.renewals}`;
      }
      return token.current;
    },
    [],
  );

  const loginWithRedirect = useCallback<MockAuth["loginWithRedirect"]>(
    async ({ appState, authorizationParams: overrides, openUrl }) => {
      const params = { ...authorizationParams, ...overrides };
      const authorize = new URL("/authorize", `https://${domain}`);
      authorize.searchParams.set("client_id", clientId);
      for (const [name, value] of Object.entries(params)) {
        if (value !== undefined) authorize.searchParams.set(name, value);
      }
      window.mockAuth0.authorizeUrl = authorize.href;

      if (window.mockAuth0.holdLogin) {
        await new Promise<never>((_resolve, reject) => {
          window.mockAuth0.rejectLogin = () => reject(new Error("Mock sign-in redirect failed"));
        });
      }
      sessionStorage.setItem(transactionKey, JSON.stringify(appState));
      const callback = new URL(params.redirect_uri);
      callback.search = "code=mock&state=mock";
      if (openUrl) await openUrl(callback.href);
      else window.location.assign(callback);
    },
    [authorizationParams, clientId, domain],
  );

  const logout = useCallback<MockAuth["logout"]>(async (options) => {
    if (window.mockAuth0.holdLogout) {
      await new Promise<void>((resolve) => {
        window.mockAuth0.releaseLogout = resolve;
      });
    }
    if (window.mockAuth0.rejectLogout) throw new Error("Mock sign-out failed");
    sessionStorage.setItem(sessionKey, "signed-out");
    token.current = "initial-token";
    setIsAuthenticated(false);
    if (options?.openUrl === false) window.mockAuth0.localLogouts += 1;
    else window.location.assign(options?.logoutParams?.returnTo ?? "/");
  }, []);

  return (
    <MockAuthContext.Provider
      value={{
        isLoading,
        isAuthenticated,
        user: isAuthenticated ? { email: email || undefined, name, nickname } : undefined,
        error,
        getAccessTokenSilently,
        loginWithRedirect,
        logout,
      }}
    >
      {children}
    </MockAuthContext.Provider>
  );
}

export function useAuth0() {
  const context = useContext(MockAuthContext);
  if (!context) throw new Error("Mock Auth0Provider is missing");
  return context;
}
