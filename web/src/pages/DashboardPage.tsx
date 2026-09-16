import { RefreshCw, Sailboat } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useQueryClient, useIsFetching } from "@tanstack/react-query";
import { Page, Button, Empty, Spinner, cx } from "@/components/ui";
import { useServices } from "@/lib/services";
import { DashboardSections } from "./DashboardSections";
import { InstallCard } from "@/components/pwa";

export default function DashboardPage() {
  const services = useServices();
  const navigate = useNavigate();
  const active = services.active;

  const qc = useQueryClient();
  const anyFetching = useIsFetching() > 0;
  const refreshAll = () => qc.invalidateQueries();

  if (services.isLoading) return <Page title="Arrmada"><div className="py-16 flex justify-center"><Spinner /></div></Page>;

  if (active.length === 0) {
    return (
      <Page title="Arrmada">
        <Empty
          icon={<Sailboat />}
          title="Welcome to Arrmada"
          description="Add your first service to see everything in one place."
          action={
            <Button variant="primary" onClick={() => navigate("/settings")}>
              Add a service
            </Button>
          }
        />
      </Page>
    );
  }

  const today = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  return (
    <Page
      title="Arrmada"
      subtitle={today}
      right={
        <button type="button" onClick={refreshAll} aria-label="Refresh" className="flex size-9 items-center justify-center rounded-full bg-surface-2 press">
          <RefreshCw className={cx("size-4", anyFetching && "animate-spin")} />
        </button>
      }
    >
      <InstallCard />
      <DashboardSections />
    </Page>
  );
}
