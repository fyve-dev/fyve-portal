import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Portal de Calidad · FYVE", template: "%s · FYVE" },
  description: "Sistema de gestión de calidad de Frutas y Verduras Exclusivas",
  robots: { index: false, follow: false },
  // Instalable en la pantalla de inicio del iPad (se abre a pantalla completa, sin barra de Safari).
  appleWebApp: { capable: true, title: "FYVE", statusBarStyle: "default" },
  formatDetection: { telephone: false, date: false, address: false, email: false },
};

export const viewport: Viewport = {
  themeColor: "#f6f6f7",
  viewportFit: "cover",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-MX" className="h-full">
      <body className="min-h-full">
        {children}
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  );
}
