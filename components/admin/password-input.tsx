"use client";

import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { Input } from "@/components/ui/field";

/** Genera contraseñas fáciles de dictar: sin caracteres ambiguos (0/O, 1/l). */
function generate() {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const arr = new Uint32Array(10);
  crypto.getRandomValues(arr);
  return Array.from(arr, (n) => chars[n % chars.length]).join("");
}

export function PasswordInput({ id, name }: { id: string; name: string }) {
  const [value, setValue] = useState("");
  return (
    <div className="flex gap-2">
      <Input
        id={id}
        name={name}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        required
        minLength={8}
        autoComplete="new-password"
        spellCheck={false}
        autoCapitalize="none"
        autoCorrect="off"
        className="font-mono"
      />
      <button
        type="button"
        onClick={() => setValue(generate())}
        className="pressable group inline-flex h-12 shrink-0 items-center gap-2 rounded-xl px-4 text-base font-medium text-ink-2 ring-1 ring-line ring-inset hover:bg-canvas hover:text-ink active:bg-ink/[0.06]"
      >
        <RefreshCw className="size-5 transition-transform duration-300 ease-out group-active:rotate-90" /> Generar
      </button>
    </div>
  );
}
