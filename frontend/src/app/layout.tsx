import type { Metadata } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import { ThemeProvider, Theme } from "@/components/ThemeProvider";

export const metadata: Metadata = {
  title: "Dataplant — Analítica industrial",
  description: "Transforma tus Excels en dashboards de KPIs industriales",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const theme: Theme = cookies().get("theme")?.value === "dark" ? "dark" : "light";

  return (
    <html lang="es" data-theme={theme}>
      <body className="bg-bg text-text font-sans min-h-screen">
        <ThemeProvider initialTheme={theme}>{children}</ThemeProvider>
      </body>
    </html>
  );
}
