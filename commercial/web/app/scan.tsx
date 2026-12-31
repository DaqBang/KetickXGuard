"use client";
import { useEffect, useRef, useState } from "react";
import type { T } from "./ui";
type Reader = new () => {
  detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
};
export function Scan({
  t,
  select,
}: {
  t: T;
  select: (sku: string) => boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [active, start] = useState(false),
    [error, warn] = useState(false);
  const handler = useRef(select);
  useEffect(() => {
    handler.current = select;
  }, [select]);
  useEffect(() => {
    if (!active) return;
    let alive = true,
      stream: MediaStream | undefined,
      timer: number | undefined;
    async function open() {
      const Reader = (window as Window & { BarcodeDetector?: Reader })
        .BarcodeDetector;
      if (!Reader) throw Error();
      const scanner = new Reader();
      const camera = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      if (!alive) {
        camera.getTracks().forEach((x) => x.stop());
        return;
      }
      stream = camera;
      const v = video.current!;
      v.srcObject = stream;
      await v.play();
      async function tick() {
        if (!alive) return;
        try {
          const [result] = await scanner.detect(v);
          if (!alive) return;
          if (result) {
            warn(!handler.current(result.rawValue.trim().toUpperCase()));
            start(false);
          } else timer = window.setTimeout(tick, 300);
        } catch {
          if (alive) {
            warn(true);
            start(false);
          }
        }
      }
      await tick();
    }
    open().catch(() => {
      if (alive) {
        warn(true);
        start(false);
      }
    });
    return () => {
      alive = false;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((x) => x.stop());
    };
  }, [active]);
  return (
    <details
      onToggle={(e) => {
        if (!e.currentTarget.open) start(false);
      }}
    >
      <summary>{t("Imbas SKU", "Scan SKU")}</summary>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const f = e.currentTarget;
          warn(
            !select(String(new FormData(f).get("sku")).trim().toUpperCase()),
          );
          f.reset();
        }}
      >
        <label>
          {t("Pengimbas USB atau papan kekunci", "USB scanner or keyboard")}
          <input name="sku" required maxLength={120} />
        </label>
        <button>{t("Tambah SKU", "Add SKU")}</button>
        <button
          type="button"
          onClick={() => {
            warn(false);
            start(!active);
          }}
        >
          {active
            ? t("Tutup kamera", "Stop camera")
            : t("Guna kamera", "Use camera")}
        </button>
        {active && <video playsInline muted ref={video} />}
        {error && (
          <small role="alert">
            {t(
              "Semak kamera, SKU, syif dan baki stok.",
              "Check camera, SKU, shift and stock.",
            )}
          </small>
        )}
      </form>
    </details>
  );
}
