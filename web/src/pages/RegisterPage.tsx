import { useState } from "react";
import { Sailboat } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { Button, Input, ErrorBox } from "@/components/ui";

const MIN_LENGTH = 8;

export default function RegisterPage() {
  const auth = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const tooShort = password.length > 0 && password.length < MIN_LENGTH;
  const mismatch = confirm.length > 0 && confirm !== password;
  const canSubmit = password.length >= MIN_LENGTH && confirm === password && !busy;

  return (
    <div className="flex min-h-full flex-col items-center justify-center p-6 safe-top safe-bottom">
      <form
        className="w-full max-w-sm flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!canSubmit) return;
          setBusy(true);
          setError(null);
          try {
            await auth.setup(password);
          } catch (err) {
            setError(err);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="flex flex-col items-center gap-2 mb-4">
          <div className="flex size-16 items-center justify-center rounded-2xl bg-accent/20 text-accent">
            <Sailboat className="size-9" />
          </div>
          <h1 className="text-2xl font-bold">Welcome to Arrmada</h1>
          <p className="text-sm text-muted text-center">Create a password to protect access to your stack. You'll use it to sign in from now on.</p>
        </div>
        <Input
          type="password"
          autoFocus
          placeholder={`New password (min ${MIN_LENGTH} characters)`}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
        />
        <Input
          type="password"
          placeholder="Confirm password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          autoComplete="new-password"
        />
        {tooShort && <p className="text-xs text-red-400 px-1">Use at least {MIN_LENGTH} characters.</p>}
        {mismatch && <p className="text-xs text-red-400 px-1">Passwords don't match.</p>}
        {error != null && <ErrorBox error={error} compact />}
        <Button type="submit" variant="primary" size="lg" loading={busy} disabled={!canSubmit}>
          Create password
        </Button>
      </form>
    </div>
  );
}
