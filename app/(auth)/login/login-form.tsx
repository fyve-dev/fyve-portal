"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setPending(true);
    setError(null);
    const { error } = await authClient.signIn
      .username({
        username: String(form.get("username")).trim().toLowerCase(),
        password: String(form.get("password")),
      })
      .catch(() => ({ error: { code: "NETWORK", status: 0 } }));
    if (error) {
      setPending(false);
      setError(
        error.code === "BANNED_USER"
          ? "Esta cuenta está desactivada. Pide ayuda al administrador."
          : error.status === 429
            ? "Demasiados intentos. Espera un minuto e intenta de nuevo."
            : error.status === 401 || error.status === 400 || error.status === 403
              ? "Usuario o contraseña incorrectos."
              : !navigator.onLine || !error.status
                ? "No hay conexión a internet. Revisa la señal e intenta de nuevo."
                : "No se pudo iniciar sesión. Intenta de nuevo en un momento.",
      );
      return;
    }
    const next = params.get("next");
    router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <Field label="Usuario" htmlFor="username">
        <Input
          id="username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="next"
          required
          autoFocus
          className="h-14"
        />
      </Field>
      <Field label="Contraseña" htmlFor="password">
        <Input id="password" name="password" type="password" autoComplete="current-password" enterKeyHint="go" required className="h-14" />
      </Field>
      {error && (
        <p role="alert" className="appear rounded-xl bg-red-50 px-4 py-3 text-[15px] text-red-700">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" className="mt-1 w-full" loading={pending}>
        {pending ? "Entrando…" : "Entrar"}
      </Button>
    </form>
  );
}
