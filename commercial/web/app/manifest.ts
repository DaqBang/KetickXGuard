import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "KetickXGuard",
    short_name: "XGuard",
    start_url: "/",
    display: "standalone",
    theme_color: "#19231f",
    background_color: "#f5f7f6",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
