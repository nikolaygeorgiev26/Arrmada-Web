import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { isConfigured, type Service, type ServiceKind } from "./kinds";

export const SERVICES_KEY = ["services"];

const changeListeners = new Set<(serviceId: string) => void>();

/** Called with a service's id after it is saved or deleted in Settings, so per-service caches can reset. */
export function onServiceChanged(listener: (serviceId: string) => void): () => void {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}

function serviceChanged(serviceId: string) {
  changeListeners.forEach((listener) => listener(serviceId));
}

export function useServices() {
  const q = useQuery({ queryKey: SERVICES_KEY, queryFn: () => api<Service[]>("/services"), staleTime: 60_000 });
  const all = q.data ?? [];
  const active = all.filter(isConfigured);
  return {
    ...q,
    all,
    active,
    ofKind: (kind: ServiceKind) => active.filter((s) => s.kind === kind),
    first: (kind: ServiceKind) => active.find((s) => s.kind === kind),
    has: (kind: ServiceKind) => active.some((s) => s.kind === kind),
  };
}

export interface ServiceInput {
  id?: string;
  kind: ServiceKind;
  name: string;
  url: string;
  apiKey?: string;
  username?: string;
  password?: string;
  enabled: boolean;
  insecure: boolean;
}

export function useSaveService() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ServiceInput) =>
      input.id ? api<Service>(`/services/${input.id}`, { method: "PUT", body: input }) : api<Service>("/services", { method: "POST", body: input }),
    onSuccess: (saved) => {
      serviceChanged(saved.id);
      return qc.invalidateQueries({ queryKey: SERVICES_KEY });
    },
  });
}

export function useDeleteService() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/services/${id}`, { method: "DELETE" }),
    onSuccess: (_res, id) => {
      serviceChanged(id);
      return qc.invalidateQueries({ queryKey: SERVICES_KEY });
    },
  });
}
