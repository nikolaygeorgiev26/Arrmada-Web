import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { api } from "./api";

export interface AuthStatus {
  required: boolean;
  authenticated: boolean;
  needsSetup: boolean;
  canChangePassword: boolean;
}

export function useAuth() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["auth"], queryFn: () => api<AuthStatus>("/auth/status"), staleTime: Infinity, retry: 1 });
  useEffect(() => {
    const handler = () => qc.setQueryData<AuthStatus>(["auth"], (old) => (old ? { ...old, authenticated: false } : old));
    window.addEventListener("arrmada:unauthenticated", handler);
    return () => window.removeEventListener("arrmada:unauthenticated", handler);
  }, [qc]);
  return {
    ...q,
    setup: async (password: string) => {
      await api("/auth/setup", { method: "POST", body: { password } });
      qc.setQueryData<AuthStatus>(["auth"], (old) => ({ required: true, authenticated: true, needsSetup: false, canChangePassword: old?.canChangePassword ?? true }));
      qc.invalidateQueries();
    },
    login: async (password: string) => {
      await api("/auth/login", { method: "POST", body: { password } });
      qc.setQueryData<AuthStatus>(["auth"], (old) => ({ required: true, authenticated: true, needsSetup: false, canChangePassword: old?.canChangePassword ?? false }));
      qc.invalidateQueries();
    },
    changePassword: async (currentPassword: string, newPassword: string) => {
      await api("/auth/password", { method: "POST", body: { currentPassword, newPassword } });
    },
    logout: async () => {
      await api("/auth/logout", { method: "POST" });
      qc.setQueryData<AuthStatus>(["auth"], (old) => ({ required: true, authenticated: false, needsSetup: false, canChangePassword: old?.canChangePassword ?? false }));
    },
  };
}
