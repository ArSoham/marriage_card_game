import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Marriage · Vandol Edition",
    short_name: "Marriage",
    start_url: "/",
    display: "fullscreen",
    orientation: "landscape",
    background_color: "#062e1f",
    theme_color: "#062e1f",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
