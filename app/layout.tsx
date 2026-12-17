import type { Metadata, Viewport } from "next";
import { Inter, Barlow_Condensed } from "next/font/google";
import "./globals.css";

// Reference type system (flygowild.com): Inter is the UI font and the
// display face for prices/times; Barlow Condensed carries the wordmark
// and big display headlines. Mono stays the system stack.
const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

const barlow = Barlow_Condensed({
  subsets: ["latin"],
  display: "swap",
  weight: ["600", "700", "800", "900"],
  variable: "--font-barlow",
});

export const metadata: Metadata = {
  title: "GoWild Board",
  description: "Personal Frontier GoWild fare board with push alerts",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "GoWild",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  // Dark-first: the app renders the near-black system in every scheme.
  themeColor: "#0B0D10",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// Pre-paint theme script (Next docs: "preventing flash before
// hydration" — Themes). Reads the persisted settings and applies the
// saved theme to <html> synchronously in <head>, before CSS paints.
// Presets only need data-theme (their tokens live in globals.css);
// "custom" also needs its accent tokens and, for the light scheme,
// the CUSTOM_LIGHT_VARS base from useSettings.ts as inline props —
// keep the light map below in sync with that one.
const THEME_SCRIPT = `(function(){try{var s=JSON.parse(localStorage.getItem("gowild-board-settings-v1")||"{}"),d=document.documentElement,t=s.theme;if(!t||t==="fgw")return;d.setAttribute("data-theme",t);if(t!=="custom")return;var a=/^#[0-9a-fA-F]{6}$/.test(s.customAccent||"")?s.customAccent:"#FF5A1F",n=parseInt(a.slice(1),16),r=(n>>16&255)+","+(n>>8&255)+","+(n&255),L=s.customScheme==="light";d.style.setProperty("--accent",a);d.style.setProperty("--accent-fill",a);d.style.setProperty("--accent-rgb",r);d.style.setProperty("--accent-soft","rgba("+r+","+(L?0.16:0.13)+")");d.style.setProperty("--on-accent","#0A0A0A");if(L){var m={"--bg":"#F6F1E5","--surface":"#FFFDF6","--surface-2":"#EFE7D3","--text":"#1E1B14","--muted":"#6E675A","--faint":"#9C9584","--border":"#DED2B8","--line-bright":"#C6B995","--gw":"#177A48","--gw-soft":"rgba(23, 122, 72, 0.1)","--gw-rgb":"23, 122, 72","--den":"#1668B0","--den-soft":"rgba(22, 104, 176, 0.1)","--den-rgb":"22, 104, 176","--std":"#1E1B14","--std-soft":"rgba(30, 27, 20, 0.07)","--overlay-rgb":"30, 27, 20","--shadow-rgb":"94, 78, 44","--header-rgb":"246, 241, 229","--amber-text":"#A85B00","--amber-bg":"rgba(216, 130, 10, 0.16)","--red":"#C81E3A","--red-bg":"rgba(200, 30, 58, 0.09)","--cal-1-bg":"#177A48","--cal-1-text":"#FFFDF6","--cal-2-bg":"color-mix(in srgb, #177A48 38%, #F6F1E5)","--cal-2-text":"#1E1B14","--cal-3-bg":"color-mix(in srgb, #177A48 22%, #F6F1E5)","--cal-3-text":"#1E1B14","--cal-4-bg":"color-mix(in srgb, #177A48 12%, #F6F1E5)","--cal-4-text":"#177A48"};for(var k in m)d.style.setProperty(k,m[k]);d.style.setProperty("color-scheme","light")}}catch(e){}})()`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} ${barlow.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
