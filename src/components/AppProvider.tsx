"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { getMessages, type Locale, type Messages } from "@/lib/i18n/messages";

export interface ClientUser {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "EDITOR" | "VIEWER";
  preferredLocale: Locale;
  biggerText: boolean;
  linkedMemberId: string | null;
  twoFactorEnabled: boolean;
}

interface AppContextValue {
  user: ClientUser | null;
  familyTitle: string;
  stewardContact: string | null;
  locale: Locale;
  biggerText: boolean;
  t: Messages;
  setLocale: (l: Locale) => Promise<void>;
  setBiggerText: (v: boolean) => Promise<void>;
}

const AppContext = createContext<AppContextValue>({
  user: null,
  familyTitle: "Family Lineage & Union",
  stewardContact: null,
  locale: "en",
  biggerText: false,
  t: getMessages("en"),
  setLocale: async () => {},
  setBiggerText: async () => {},
});

export function AppProvider({
  children,
  initialUser,
  initialLocale,
  initialBiggerText,
  familyTitle,
  stewardContact,
}: {
  children: React.ReactNode;
  initialUser: ClientUser | null;
  initialLocale: Locale;
  initialBiggerText: boolean;
  familyTitle: string;
  stewardContact: string | null;
}) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  const [biggerText, setBiggerTextState] = useState<boolean>(initialBiggerText);

  useEffect(() => {
    const html = document.documentElement;
    if (biggerText) html.classList.add("bigger-text");
    else html.classList.remove("bigger-text");
    html.lang = locale;
  }, [biggerText, locale]);

  const setLocale = async (next: Locale) => {
    setLocaleState(next);
    if (initialUser) {
      await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferredLocale: next }),
      }).catch(() => {});
    } else {
      document.cookie = `locale=${next}; path=/; max-age=31536000`;
    }
  };

  const setBiggerText = async (next: boolean) => {
    setBiggerTextState(next);
    if (initialUser) {
      await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ biggerText: next }),
      }).catch(() => {});
    }
  };

  return (
    <AppContext.Provider
      value={{
        user: initialUser,
        familyTitle,
        stewardContact,
        locale,
        biggerText,
        t: getMessages(locale),
        setLocale,
        setBiggerText,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
