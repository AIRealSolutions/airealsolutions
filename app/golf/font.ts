import localFont from "next/font/local";

export const serif = localFont({
  src: [
    { path: "../../assets/fonts/libre-caslon-text-latin-400-normal.woff2", weight: "400" },
    { path: "../../assets/fonts/libre-caslon-text-latin-700-normal.woff2", weight: "700" },
  ],
  variable: "--golf-serif",
  display: "swap",
});
