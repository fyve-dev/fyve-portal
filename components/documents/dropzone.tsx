"use client";

import { Upload } from "lucide-react";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";

export function Dropzone({
  multiple,
  onFiles,
  hint,
}: {
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  hint?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const files = Array.from(e.dataTransfer.files);
        if (files.length) onFiles(multiple ? files : files.slice(0, 1));
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget || !(e.target as HTMLElement).closest("button")) inputRef.current?.click();
      }}
      className={cn(
        "group flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-8 text-center",
        "transition-[background-color,border-color,transform] duration-200 ease-out",
        over
          ? "scale-[1.01] border-brand-500 bg-brand-50"
          : "border-line bg-canvas/50 hover:border-ink/25 hover:bg-canvas",
      )}
    >
      <Upload className={cn("size-6 transition-[color,transform] duration-200 ease-out", over ? "-translate-y-0.5 text-brand-600" : "text-ink-3 group-hover:text-ink-2")} aria-hidden />
      <p className="text-sm text-ink-2">
        Arrastra {multiple ? "archivos" : "un archivo"} aquí o{" "}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            inputRef.current?.click();
          }}
          className="font-medium text-brand-600 underline-offset-2 hover:underline"
        >
          elige {multiple ? "archivos" : "uno"}
        </button>
      </p>
      {hint && <p className="text-xs text-ink-3">{hint}</p>}
      <input
        ref={inputRef}
        type="file"
        multiple={multiple}
        className="sr-only"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length) onFiles(files);
          e.target.value = "";
        }}
      />
    </div>
  );
}
