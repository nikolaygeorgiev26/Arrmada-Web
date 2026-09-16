import { useState } from "react";
import { useServices } from "@/lib/services";
import { KINDS, type Service, type ServiceKind } from "@/lib/kinds";
import { Empty, Button, Select } from "@/components/ui";
import { useNavigate } from "react-router-dom";

/** Picks the instance to show for a kind (with a selector when there are several). */
export function useInstance(kind: ServiceKind): { service?: Service; picker: React.ReactNode } {
  const services = useServices();
  const list = services.ofKind(kind);
  const [selected, setSelected] = useState<string | null>(null);
  const service = list.find((s) => s.id === selected) ?? list[0];
  const picker =
    list.length > 1 ? (
      <Select value={service?.id} onChange={(e) => setSelected(e.target.value)} className="!h-8 !w-auto text-xs px-2">
        {list.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </Select>
    ) : null;
  return { service, picker };
}

export function NotConfigured({ kind }: { kind: ServiceKind }) {
  const meta = KINDS[kind];
  const navigate = useNavigate();
  return (
    <Empty
      icon={<meta.icon />}
      title={`${meta.name} isn't set up`}
      description={`Add your ${meta.name} URL and credentials to get started.`}
      action={
        <Button variant="primary" onClick={() => navigate("/settings")}>
          Open Settings
        </Button>
      }
    />
  );
}
