import type { MetadataRoute } from "next";
import { brand } from "@/lib/brand";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: brand.name,
    short_name: brand.name,
    description: brand.description,
    start_url: "/",
    display: "standalone",
    background_color: "#141817",
    theme_color: "#141817",
    icons: [{ src: "/forge-icon.png", sizes: "842x666", type: "image/png" }],
  };
}
