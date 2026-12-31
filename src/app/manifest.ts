import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SYNERGIA ALL STARS",
    short_name: "SYNERGIA",
    description:
      "Escuela Exclusiva de Porrismo · Sistema Administrativo, Control de Atletas, Pagos y Contabilidad.",
    start_url: "/sistema",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#070B14",
    theme_color: "#070B14",
    lang: "es",
    categories: ["sports", "education", "productivity"],
    icons: [
      {
        src: "/pwa-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/pwa-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/pwa-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
