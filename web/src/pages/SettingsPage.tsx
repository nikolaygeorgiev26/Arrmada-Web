import { useState } from "react";
import { Plus, LogOut, ExternalLink, Check, XCircle, KeyRound } from "lucide-react";
import { useServices, useSaveService, useDeleteService, type ServiceInput } from "@/lib/services";
import { KINDS, SERVICE_KINDS, isConfigured, type Service, type ServiceKind } from "@/lib/kinds";
import { useAuth } from "@/lib/auth";
import { checkHealth } from "@/services/registry";
import { errorMessage } from "@/lib/api";
import { InstallRows } from "@/components/pwa";
import { Page, Section, List, Row, Badge, Button, Sheet, Field, Input, Toggle, Confirm, useToast, ActionSheet, cx } from "@/components/ui";

export default function SettingsPage() {
  const services = useServices();
  const auth = useAuth();
  const [editing, setEditing] = useState<Service | null>(null);
  const [adding, setAdding] = useState<ServiceKind | null>(null);
  const [pickKind, setPickKind] = useState(false);
  const [changePw, setChangePw] = useState(false);

  return (
    <Page
      title="Settings"
      right={
        <Button variant="primary" size="sm" onClick={() => setPickKind(true)}>
          <Plus className="size-4" /> Add
        </Button>
      }
    >
      <Section title="Services">
        <List>
          {services.all.length === 0 && <div className="px-3 py-6 text-center text-sm text-muted">No services yet. Tap Add to connect one.</div>}
          {services.all.map((s) => {
            const meta = KINDS[s.kind];
            return (
              <Row key={s.id} onClick={() => setEditing(s)} chevron>
                <div className="flex items-center gap-3">
                  <div className="flex size-10 items-center justify-center rounded-xl shrink-0" style={{ background: `color-mix(in srgb, ${meta.hex} 18%, transparent)`, color: meta.hex }}>
                    <meta.icon className="size-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium truncate">{s.name}</span>
                      {s.name !== meta.name && <span className="text-xs text-muted">{meta.name}</span>}
                    </div>
                    <div className="text-xs text-muted truncate">{s.url}</div>
                  </div>
                  {!s.enabled ? <Badge>Off</Badge> : !isConfigured(s) ? <Badge color="radarr">Incomplete</Badge> : null}
                </div>
              </Row>
            );
          })}
        </List>
        <p className="mt-2 text-[11px] text-muted px-1">Credentials are stored on the server in the data volume and never sent to the browser.</p>
      </Section>

      <Section title="App">
        <List>
          <InstallRows />
        </List>
        <p className="mt-2 text-[11px] text-muted px-1">Installed as a home-screen app, Arrmada opens full-screen with its own icon and keeps its shell cached for instant launches.</p>
      </Section>

      <Section title="About">
        <List>
          <Row>
            <div className="flex justify-between text-sm">
              <span>Version</span>
              <span className="text-muted">{__APP_VERSION__}</span>
            </div>
          </Row>
          <a href="https://wiki.servarr.com" target="_blank" rel="noreferrer" className="block">
            <Row chevron>
              <div className="flex items-center gap-2 text-sm">
                <ExternalLink className="size-4 text-muted" /> Servarr wiki
              </div>
            </Row>
          </a>
          {auth.data?.canChangePassword && (
            <Row onClick={() => setChangePw(true)} chevron>
              <div className="flex items-center gap-2 text-sm">
                <KeyRound className="size-4 text-muted" /> Change password
              </div>
            </Row>
          )}
          {auth.data?.required && (
            <Row onClick={() => auth.logout()}>
              <div className="flex items-center gap-2 text-sm text-red-400">
                <LogOut className="size-4" /> Sign out
              </div>
            </Row>
          )}
        </List>
      </Section>

      {changePw && <ChangePasswordSheet onClose={() => setChangePw(false)} />}

      <ActionSheet
        open={pickKind}
        onClose={() => setPickKind(false)}
        title="Add a service"
        items={SERVICE_KINDS.map((kind) => ({
          label: `${KINDS[kind].name} — ${KINDS[kind].subtitle}`,
          icon: (() => {
            const Icon = KINDS[kind].icon;
            return <Icon style={{ color: KINDS[kind].hex }} />;
          })(),
          onClick: () => setAdding(kind),
        }))}
      />

      {(editing || adding) && (
        <ServiceEditor
          service={editing}
          kind={editing?.kind ?? adding!}
          onClose={() => {
            setEditing(null);
            setAdding(null);
          }}
        />
      )}
    </Page>
  );
}

function ServiceEditor({ service, kind, onClose }: { service: Service | null; kind: ServiceKind; onClose: () => void }) {
  const meta = KINDS[kind];
  const save = useSaveService();
  const remove = useDeleteService();
  const { push } = useToast();
  const [form, setForm] = useState<ServiceInput>({
    id: service?.id,
    kind,
    name: service?.name ?? meta.name,
    url: service?.url ?? "",
    apiKey: undefined,
    username: service?.username ?? "",
    password: undefined,
    enabled: service?.enabled ?? true,
    insecure: service?.insecure ?? false,
  });
  const [test, setTest] = useState<{ state: "idle" | "busy" | "ok" | "fail"; message?: string }>({ state: "idle" });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = <K extends keyof ServiceInput>(k: K, v: ServiceInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  const runTest = async () => {
    setTest({ state: "busy" });
    try {
      // Save first (the proxy needs the credentials server-side), then ping.
      const saved = await save.mutateAsync(form);
      setForm((f) => ({ ...f, id: saved.id, apiKey: undefined, password: undefined }));
      const h = await checkHealth(saved);
      const parts = ["Connected"];
      if (h.version) parts.push(`v${h.version}`);
      if (h.summary) parts.push(h.summary);
      setTest({ state: "ok", message: parts.join(" · ") });
    } catch (e) {
      setTest({ state: "fail", message: errorMessage(e) });
    }
  };

  const onSave = async () => {
    try {
      await save.mutateAsync(form);
      push("Saved", "success");
      onClose();
    } catch (e) {
      push(errorMessage(e), "error");
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={service ? service.name : `Add ${meta.name}`}
      footer={
        <>
          {service && (
            <Button variant="danger" onClick={() => setConfirmDelete(true)}>
              Remove
            </Button>
          )}
          <Button className="flex-1" onClick={runTest} loading={test.state === "busy"} disabled={!form.url}>
            Test
          </Button>
          <Button className="flex-1" variant="primary" onClick={onSave} loading={save.isPending} disabled={!form.url}>
            Save
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        <div className="flex items-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-xl" style={{ background: `color-mix(in srgb, ${meta.hex} 18%, transparent)`, color: meta.hex }}>
            <meta.icon className="size-6" />
          </div>
          <div>
            <div className="font-semibold">{meta.name}</div>
            <div className="text-xs text-muted">{meta.subtitle}</div>
          </div>
        </div>

        <Field label="Name">
          <Input value={form.name} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <Field label="URL" hint="The address you use in the browser, including the port. Works with LAN or Tailscale IPs.">
          <Input
            value={form.url}
            onChange={(e) => set("url", e.target.value)}
            placeholder={`http://homeserver:${meta.port}`}
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
        </Field>

        {meta.auth === "credentials" ? (
          <>
            <Field label="Username">
              <Input value={form.username ?? ""} onChange={(e) => set("username", e.target.value)} autoCapitalize="none" autoCorrect="off" />
            </Field>
            <Field label="Password" hint={meta.hint}>
              <Input
                type="password"
                value={form.password ?? ""}
                onChange={(e) => set("password", e.target.value)}
                placeholder={service?.hasCredentials ? "•••••••• (unchanged)" : ""}
              />
            </Field>
          </>
        ) : (
          <Field label={meta.apiKeyLabel} hint={meta.hint}>
            <Input
              type="password"
              value={form.apiKey ?? ""}
              onChange={(e) => set("apiKey", e.target.value)}
              placeholder={service?.hasApiKey ? "•••••••• (unchanged)" : ""}
              autoCapitalize="none"
              autoCorrect="off"
            />
          </Field>
        )}

        <div className="card px-3">
          <Toggle checked={form.enabled} onChange={(v) => set("enabled", v)} label="Enabled" />
          <div className="border-t border-border" />
          <Toggle checked={form.insecure} onChange={(v) => set("insecure", v)} label="Allow self-signed certificates" description="Only needed for https:// with a private certificate" />
        </div>

        {test.state !== "idle" && test.state !== "busy" && (
          <div className={cx("flex items-start gap-2 rounded-xl px-3 py-2 text-sm", test.state === "ok" ? "bg-green-500/10 text-green-400" : "bg-red-500/10 text-red-400")}>
            {test.state === "ok" ? <Check className="size-4 mt-0.5 shrink-0" /> : <XCircle className="size-4 mt-0.5 shrink-0" />}
            <span className="break-words">{test.message}</span>
          </div>
        )}
      </div>

      <Confirm
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={`Remove ${service?.name}?`}
        description="The saved URL and credentials will be deleted from the server."
        confirmLabel="Remove"
        danger
        onConfirm={async () => {
          if (service) await remove.mutateAsync(service.id);
          onClose();
        }}
      />
    </Sheet>
  );
}

export function ServiceRowIcon({ kind, className }: { kind: ServiceKind; className?: string }) {
  const meta = KINDS[kind];
  return (
    <div className={cx("flex size-10 items-center justify-center rounded-xl shrink-0", className)} style={{ background: `color-mix(in srgb, ${meta.hex} 18%, transparent)`, color: meta.hex }}>
      <meta.icon className="size-5" />
    </div>
  );
}


function ChangePasswordSheet({ onClose }: { onClose: () => void }) {
  const auth = useAuth();
  const { push } = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  const tooShort = next.length > 0 && next.length < 8;
  const mismatch = confirm.length > 0 && confirm !== next;
  const canSave = current.length > 0 && next.length >= 8 && confirm === next && !busy;

  const onSave = async () => {
    if (!canSave) return;
    setBusy(true);
    try {
      await auth.changePassword(current, next);
      push("Password changed", "success");
      onClose();
    } catch (e) {
      push(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title="Change password"
      footer={
        <Button className="flex-1" variant="primary" onClick={onSave} loading={busy} disabled={!canSave}>
          Save
        </Button>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        <Field label="Current password">
          <Input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
        </Field>
        <Field label="New password" hint="At least 8 characters.">
          <Input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />
        </Field>
        <Field label="Confirm new password">
          <Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
        </Field>
        {tooShort && <p className="text-xs text-red-400">Use at least 8 characters.</p>}
        {mismatch && <p className="text-xs text-red-400">Passwords don't match.</p>}
      </div>
    </Sheet>
  );
}
