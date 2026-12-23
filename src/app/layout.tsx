import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import "./globals.css";
import { getCurrentUser } from "@/lib/dal";
import { ensureDefaultSettings } from "@/lib/lineage";
import { AppProvider } from "@/components/AppProvider";
import { AppShell } from "@/components/AppShell";
import type { Locale } from "@/lib/i18n/messages";

const inter = localFont({
  src: [
    { path: "../fonts/inter-latin-400.woff2", weight: "400", style: "normal" },
    { path: "../fonts/inter-latin-ext-400.woff2", weight: "400", style: "normal" },
    { path: "../fonts/inter-latin-600.woff2", weight: "600", style: "normal" },
    { path: "../fonts/inter-latin-ext-600.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-inter",
  display: "swap",
});

const lora = localFont({
  src: [
    { path: "../fonts/lora-latin-400.woff2", weight: "400", style: "normal" },
    { path: "../fonts/lora-latin-ext-400.woff2", weight: "400", style: "normal" },
    { path: "../fonts/lora-latin-600.woff2", weight: "600", style: "normal" },
    { path: "../fonts/lora-latin-ext-600.woff2", weight: "600", style: "normal" },
    { path: "../fonts/lora-latin-700.woff2", weight: "700", style: "normal" },
    { path: "../fonts/lora-latin-ext-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-lora",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Fam Lineage & Union",
  description: "A private, living record of our fam roots, trunk, branches, and unions.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#FAF8F5",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  let familyTitle = "Fam Lineage & Union";
  let stewardContact: string | null = null;
  try {
    const settings = await ensureDefaultSettings();
    familyTitle =
      settings.familyTitle === "Family Lineage & Union"
        ? "Fam Lineage & Union"
        : settings.familyTitle;
    stewardContact = settings.stewardContact;
  } catch {
    // DB may not be migrated during initial build
  }

  const cookieStore = await cookies();
  const cookieLocale = cookieStore.get("locale")?.value;
  const resolvedLocale: Locale =
    user?.preferredLocale ||
    (cookieLocale === "rw" ? "rw" : cookieLocale === "fr" ? "fr" : "en");

  return (
    <html
      lang={resolvedLocale}
      className={`${inter.variable} ${lora.variable} ${user?.biggerText ? "bigger-text" : ""}`}
    >
      <body className="antialiased">
        <AppProvider
          initialUser={
            user
              ? {
                  id: user.id,
                  name: user.name,
                  email: user.email,
                  role: user.role,
                  preferredLocale: user.preferredLocale,
                  biggerText: user.biggerText,
                  linkedMemberId: user.linkedMemberId,
                  twoFactorEnabled: user.twoFactorEnabled,
                }
              : null
          }
          initialLocale={resolvedLocale}
          initialBiggerText={user?.biggerText ?? false}
          familyTitle={familyTitle}
          stewardContact={stewardContact}
        >
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
