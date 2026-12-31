"use client";
import { brand, useDisplay } from "./ui";
export default function Home() {
  const { t, controls } = useDisplay();
  return (
    <main className="box auth stack">
      {brand}
      {controls}
      <h1>{t("Ruang kerja", "Workspace")}</h1>
      <p>
        {t(
          "Akses memerlukan akaun syarikat.",
          "A company account is required.",
        )}
      </p>
    </main>
  );
}
