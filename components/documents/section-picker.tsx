"use client";

import { sectionLabel, type ModuleSection } from "@/lib/modules";
import { SegmentedControl } from "@/components/ui/segmented";

/** Carpeta de un documento, en módulos que tienen carpetas. "" = sin carpeta. */
export function SectionPicker({
  sections,
  value,
  onChange,
  disabled,
}: {
  sections: ModuleSection[];
  value: string;
  onChange: (key: string) => void;
  disabled?: boolean;
}) {
  return (
    <SegmentedControl
      aria-label="Carpeta"
      fullWidth
      disabled={disabled}
      value={value}
      onChange={onChange}
      options={[...sections.map((s) => ({ value: s.key, label: sectionLabel(s) })), { value: "", label: "Sin carpeta" }]}
    />
  );
}
