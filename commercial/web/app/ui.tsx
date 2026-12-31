"use client";
import { useEffect, useState, type ReactNode } from "react";
import {
  ShieldCheck,
  Moon,
  Sun,
  LogOut,
  Languages,
  Search,
} from "lucide-react";
export type T = (ms: string, en: string) => string;
export function useDisplay() {
  const [en, language] = useState(false),
    [dark, mode] = useState(false);
  useEffect(() => {
    language(localStorage.getItem("language") === "en");
    mode(localStorage.getItem("mode") === "dark");
  }, []);
  useEffect(() => {
    document.documentElement.lang = en ? "en" : "ms";
    document.documentElement.dataset.mode = dark ? "dark" : "light";
  }, [en, dark]);
  const t: T = (ms, eng) => (en ? eng : ms);
  const controls = (
    <div className="flex gap-2">
      <button
        aria-label={t("Bahasa Inggeris", "Malay")}
        onClick={() => {
          localStorage.setItem("language", en ? "ms" : "en");
          language(!en);
        }}
      >
        <Languages />
        {en ? "BM" : "EN"}
      </button>
      <button
        aria-label={t("Tukar tema", "Change theme")}
        onClick={() => {
          localStorage.setItem("mode", dark ? "light" : "dark");
          mode(!dark);
        }}
      >
        {dark ? <Sun /> : <Moon />}
      </button>
    </div>
  );
  return { t, controls };
}
export const brand = (
  <div className="brand">
    <ShieldCheck />
    KetickXGuard
  </div>
);
export function Frame({
  t,
  controls,
  identity,
  logout,
  children,
  pages,
  index,
  select,
}: {
  t: T;
  controls: ReactNode;
  identity: string;
  logout: () => void;
  children: ReactNode;
  pages: [ReactNode, string][];
  index: number;
  select: (i: number) => void;
}) {
  return (
    <div className="shell">
      <aside>
        {brand}
        <nav>
          {pages.map(([icon, label], i) => (
            <button
              key={i}
              aria-current={index === i ? "page" : undefined}
              className={index === i ? "active" : ""}
              onClick={() => select(i)}
            >
              {icon}
              {label}
            </button>
          ))}
        </nav>
        <footer>
          <small>{identity}</small>
          <button onClick={logout}>
            <LogOut />
            {t("Log keluar", "Sign out")}
          </button>
        </footer>
      </aside>
      <main>
        <header>
          <h1>{pages[index]?.[1]}</h1>
          {controls}
        </header>
        {children}
      </main>
    </div>
  );
}
export function Filter({
  t,
  value,
  change,
}: {
  t: T;
  value: string;
  change: (s: string) => void;
}) {
  return (
    <label className="flex! items-center">
      <Search />
      <input
        className="grow"
        type="search"
        aria-label={t("Cari", "Search")}
        placeholder={t("Cari rekod…", "Search records…")}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
}
export function money(sen: number) {
  return (
    "RM " +
    (sen / 100).toLocaleString("en-MY", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}
