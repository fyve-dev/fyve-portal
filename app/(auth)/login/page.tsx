import Image from "next/image";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getSessionUser } from "@/lib/dal";
import { LoginForm } from "./login-form";

export const metadata = { title: "Iniciar sesión" };

export default async function LoginPage() {
  // Sesión válida (no solo una cookie) → al portal.
  if (await getSessionUser()) redirect("/");

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <Image src="/fyve-logo.png" alt="FYVE" width={72} height={72} priority className="mb-5 rounded-full" />
          <h1 className="text-2xl">Portal de Calidad</h1>
          <p className="mt-1 text-ink-2">Frutas y Verduras Exclusivas</p>
        </div>
        <div className="rounded-2xl bg-surface p-6 shadow-[var(--shadow-card)] ring-1 ring-line/70">
          <Suspense>
            <LoginForm />
          </Suspense>
        </div>
        <p className="mt-6 text-center text-[13px] text-ink-3">
          ¿No tienes cuenta o olvidaste tu contraseña? Pide ayuda al administrador.
        </p>
      </div>
    </main>
  );
}
