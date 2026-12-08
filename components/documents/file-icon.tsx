import { File, FileImage, FileSpreadsheet, FileText } from "lucide-react";

export function FileIcon({ mimeType, className }: { mimeType: string; className?: string }) {
  if (mimeType === "application/pdf")
    return <FileText className={className} style={{ color: "hsl(0 70% 50%)" }} aria-hidden />;
  if (mimeType.startsWith("image/")) return <FileImage className={className} style={{ color: "hsl(260 50% 55%)" }} aria-hidden />;
  if (mimeType.includes("sheet") || mimeType.includes("excel") || mimeType === "text/csv")
    return <FileSpreadsheet className={className} style={{ color: "hsl(140 55% 35%)" }} aria-hidden />;
  if (mimeType.includes("word")) return <FileText className={className} style={{ color: "hsl(215 70% 45%)" }} aria-hidden />;
  return <File className={className} style={{ color: "hsl(240 4% 56%)" }} aria-hidden />;
}
