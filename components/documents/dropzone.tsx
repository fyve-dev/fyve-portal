"use client";

import { FolderOpen, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { buttonClass } from "@/components/ui/button";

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
        "group flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-6 py-8 text-center",
        "transition-[background-color,border-color,transform] duration-200 ease-out",
        over
          ? "scale-[1.01] border-brand-500 bg-brand-50"
          : "border-line bg-canvas/50 hover:border-ink/25 hover:bg-canvas",
      )}
    >
      <Upload
        className={cn("size-8 transition-[color,transform] duration-200 ease-out", over ? "-translate-y-0.5 text-brand-600" : "text-ink-3 group-hover:text-ink-2")}
        aria-hidden
      />
      {/* En iPad casi nunca se arrastra: el botón grande es la acción principal. */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          inputRef.current?.click();
        }}
        className={buttonClass({ variant: "brand", size: "lg" })}
      >
        <FolderOpen /> Elegir {multiple ? "archivos" : "archivo"}
      </button>
      <p className="text-[15px] text-ink-3">o {multiple ? "arrástralos" : "arrástralo"} aquí</p>
      {hint && <p className="text-sm text-ink-3">{hint}</p>}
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
