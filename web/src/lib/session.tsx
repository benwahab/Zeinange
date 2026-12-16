import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api } from "./api";

export interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role_id: string;
  role_code: string;
  role_name: string;
  data_scope: "all" | "agency" | "own" | "self";
  agency_id: string | null;
  worker_kind: "employee" | "independent" | null;
  must_change_password: boolean;
}

export interface Me {
  authenticated: boolean;
  user: AuthUser;
  email_verified_at: string | null;
  permissions: string[];
  agency: { id: string; name: string } | null;
  worker_profile: { id: string; status: string; headline: string | null } | null;
  client_profile: { id: string; reference: string } | null;
}

interface SessionContextValue {
  status: "loading" | "anonymous" | "authenticated";
  me: Me | null;
  can: (permission: string) => boolean;
  login: (email: string, password: string) => Promise<Me>;
  register: (input: RegisterInput) => Promise<Me>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

export interface RegisterInput {
  full_name: string;
  email: string;
  phone: string;
  password: string;
  address_line?: string;
  locality_id?: string;
  consent: true;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function homePath(me: Me | null): string {
  if (!me) return "/";
  switch (me.user.role_code) {
    case "client":
      return "/espace";
    case "employee":
    case "independent":
      return "/intervenant";
    default:
      return "/admin";
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<"loading" | "anonymous" | "authenticated">("loading");
  const [me, setMe] = useState<Me | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await api.get<Me | { authenticated: false }>("/auth/me");
      if ("authenticated" in response && response.authenticated) {
        setMe(response as Me);
        setStatus("authenticated");
      } else {
        setMe(null);
        setStatus("anonymous");
      }
    } catch {
      setMe(null);
      setStatus("anonymous");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const login = useCallback(async (email: string, password: string) => {
    await api.post("/auth/login", { email, password });
    const response = await api.get<Me>("/auth/me");
    setMe(response);
    setStatus("authenticated");
    return response;
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    await api.post("/auth/register", input);
    const response = await api.get<Me>("/auth/me");
    setMe(response);
    setStatus("authenticated");
    return response;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } finally {
      setMe(null);
      setStatus("anonymous");
    }
  }, []);

  const value = useMemo<SessionContextValue>(
    () => ({
      status,
      me,
      can: (permission: string) => me?.permissions.includes(permission) ?? false,
      login,
      register,
      logout,
      refresh: load,
    }),
    [status, me, login, register, logout, load],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);
  if (!context) throw new Error("useSession doit être utilisé dans un SessionProvider.");
  return context;
}
