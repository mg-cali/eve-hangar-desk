import { createFileRoute, Link } from "@tanstack/react-router";
import { GROK_PROVIDERS, authEnabled, signIn } from "@/lib/auth/client";
import { MgMark } from "@/components/mark";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/lib/eve/constants";

export const Route = createFileRoute("/login")({ component: Login });

function Login() {
  return (
    <main className="grid min-h-dvh place-items-center px-6 py-12">
      <div className="w-full max-w-sm text-center">
        <Link to="/" className="inline-flex flex-col items-center outline-none transition-opacity hover:opacity-80">
          <MgMark className="size-12" />
          <h1 className="mt-5 text-2xl font-semibold tracking-tight">{APP_NAME}</h1>
        </Link>
        <p className="mt-2 text-sm text-muted-foreground">Sign in with Google to save linked characters on this desk.</p>
        <div className="mt-8 space-y-2">
          {authEnabled ? (
            GROK_PROVIDERS.map((p) => (
              <Button
                key={p.providerId}
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => signIn(p.providerId, { callbackURL: "/" })}
              >
                Continue with {p.label}
              </Button>
            ))
          ) : (
            <p className="text-sm text-muted-foreground">Sign-in is disabled.</p>
          )}
        </div>
      </div>
    </main>
  );
}
