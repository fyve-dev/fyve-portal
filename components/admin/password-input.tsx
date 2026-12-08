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
        className="font-mono"
      />
      <button
        type="button"
        onClick={() => setValue(generate())}
        className="pressable group inline-flex shrink-0 items-center gap-1.5 rounded-[10px] px-3 text-sm font-medium text-ink-2 ring-1 ring-line ring-inset hover:bg-canvas hover:text-ink active:bg-ink/[0.06]"
      >
        <RefreshCw className="size-4 transition-transform duration-300 ease-out group-active:rotate-90" /> Generar
      </button>
    </div>
  );
}
