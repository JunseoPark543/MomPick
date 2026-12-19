import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "맘픽 관리자", short_name: "맘픽 관리자", lang: "ko",
    start_url: "/instagram", display: "standalone", scope: "/",
    theme_color: "#ffffff", background_color: "#ffffff",
    icons: [
      { src: "/icon-192.png?v=admin-navy", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png?v=admin-navy", sizes: "512x512", type: "image/png" },
    ],
  };
}
