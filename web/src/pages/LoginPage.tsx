import { useState } from "react";
import { Sailboat } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { Button, Input, ErrorBox } from "@/components/ui";

export default function LoginPage() {
  const auth = useAuth();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  return (
    <div className="flex min-h-full flex-col items-center justify-center p-6 safe-top safe-bottom">
      <form
        className="w-full max-w-sm flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            await auth.login(password);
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
          <h1 className="text-2xl font-bold">Arrmada</h1>
          <p className="text-sm text-muted">Enter the password to continue</p>
        </div>
        <Input type="password" autoFocus placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        {error != null && <ErrorBox error={error} compact />}
        <Button type="submit" variant="primary" size="lg" loading={busy}>
          Sign in
        </Button>
      </form>
    </div>
  );
}
