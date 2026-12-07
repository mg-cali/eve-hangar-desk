import { Check, Copy, ExternalLink, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { DEVELOPER_PORTAL, EVE_CALLBACK_URL, EVE_SCOPES } from "@/lib/eve/constants";
import type { EveSettings } from "@/lib/eve/types";
import { saveEveSettings } from "@/lib/eve/functions";
import { cn } from "@/lib/utils";

export function SetupPanel({
  open,
  onOpenChange,
  settings,
  onSaved,
  onAddCharacter,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: EveSettings | undefined;
  onSaved: () => void;
  onAddCharacter: () => void;
}) {
  const callback = EVE_CALLBACK_URL;
  const [clientId, setClientId] = useState(settings?.clientId ?? "");
  const [secret, setSecret] = useState("");

  useEffect(() => {
    setClientId((current) => current || settings?.clientId || "");
  }, [settings?.clientId]);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  async function save() {
    setSaving(true);
    try {
      await saveEveSettings({ data: { clientId, clientSecret: secret || undefined } });
      toast.success("Developer settings saved");
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  function copyCallback() {
    void navigator.clipboard.writeText(callback);
    setCopied(true);
    toast.success("Callback URL copied");
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Link EVE Online</DialogTitle>
          <DialogDescription>
            Register an application on the EVE developer portal, paste its client ID, then add each
            character.
          </DialogDescription>
        </DialogHeader>

        <ol className="space-y-5 text-sm">
          <li className="space-y-2">
            <Step n={1} title="Register this callback" />
            <p className="text-muted-foreground">
              In the{" "}
              <a
                href={DEVELOPER_PORTAL}
                target="_blank"
                rel="noreferrer"
                className="text-accent hover:underline"
              >
                EVE developer portal
              </a>
              , paste this as one single line. This desk always uses this local address.
            </p>
            <div className="flex gap-2">
              <Input readOnly value={callback} className="font-mono text-xs" />
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={copyCallback}
                aria-label="Copy callback URL"
              >
                {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              </Button>
            </div>
          </li>

          <li className="space-y-2">
            <Step n={2} title="Confirm scopes" />
            <p className="text-muted-foreground">
              The next EVE login requests the {EVE_SCOPES.length} scopes this desk uses. Tokens keep only
              the scopes CCP put on that login — ticking boxes on the developer app does not rewrite
              existing characters.
            </p>
            <ul className="max-h-40 space-y-1 overflow-y-auto font-mono text-xs text-accent">
              {EVE_SCOPES.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </li>

          <li className="space-y-2">
            <Step n={3} title="Client credentials" />
            <label
              className="block text-xs font-medium text-muted-foreground"
              htmlFor="eve-client-id"
            >
              Client ID
            </label>
            <Input
              id="eve-client-id"
              value={clientId}
              placeholder="Paste your EVE application client ID"
              onChange={(e) => setClientId(e.target.value)}
              className="font-mono text-xs"
            />
            <label
              className="mt-3 block text-xs font-medium text-muted-foreground"
              htmlFor="eve-secret"
            >
              Secret key — only if you created a confidential / web app
            </label>
            <Input
              id="eve-secret"
              type="password"
              autoComplete="off"
              placeholder={
                settings?.hasSecret
                  ? "Saved — paste to replace"
                  : "Leave blank for native / PKCE apps"
              }
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              className="font-mono text-xs"
            />
            <Button type="button" variant="secondary" onClick={() => void save()} disabled={saving}>
              {saving ? <LoaderCircle className="size-4 animate-spin" /> : null}
              Save credentials
            </Button>
          </li>

          <li className="space-y-2">
            <Step n={4} title="Add a character" />
            <p className="text-muted-foreground">
              EVE SSO opens in a new window. Repeat for every character you want on this desk.
            </p>
            <Button type="button" onClick={onAddCharacter}>
              <ExternalLink className="size-4" />
              Authorize character
            </Button>
          </li>
        </ol>
      </DialogContent>
    </Dialog>
  );
}

function Step({ n, title }: { n: number; title: string }) {
  return (
    <div className="flex items-center gap-2 font-medium">
      <span
        className={cn(
          "grid size-6 place-items-center rounded-full bg-secondary text-xs text-accent",
        )}
      >
        {n}
      </span>
      {title}
    </div>
  );
}
