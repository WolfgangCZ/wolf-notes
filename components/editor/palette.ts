import { tr } from "@/lib/i18n";

/** Mid-tone text colors readable on both the light (#fff) and dark (#1b1a1d) editor surface. */
export const textColors = (): { name: string; value: string }[] => [
  { name: tr("Gray", "Šedá"), value: "#8a8580" },
  { name: tr("Brown", "Hnědá"), value: "#a0694b" },
  { name: tr("Red", "Červená"), value: "#e0453a" },
  { name: tr("Orange", "Oranžová"), value: "#e2770f" },
  { name: tr("Yellow", "Žlutá"), value: "#c7960a" },
  { name: tr("Green", "Zelená"), value: "#2f9e5a" },
  { name: tr("Teal", "Tyrkysová"), value: "#159a9c" },
  { name: tr("Blue", "Modrá"), value: "#3b82e6" },
  { name: tr("Purple", "Fialová"), value: "#9061f0" },
  { name: tr("Pink", "Růžová"), value: "#d6488f" },
];

/** Translucent highlight colors: tint whatever background is behind them, so both themes work. */
export const highlightColors = (): { name: string; value: string }[] => [
  { name: tr("Yellow", "Žlutá"), value: "rgba(250, 204, 21, 0.4)" },
  { name: tr("Orange", "Oranžová"), value: "rgba(251, 146, 60, 0.38)" },
  { name: tr("Red", "Červená"), value: "rgba(248, 113, 113, 0.38)" },
  { name: tr("Pink", "Růžová"), value: "rgba(244, 114, 182, 0.36)" },
  { name: tr("Purple", "Fialová"), value: "rgba(167, 139, 250, 0.38)" },
  { name: tr("Blue", "Modrá"), value: "rgba(96, 165, 250, 0.38)" },
  { name: tr("Teal", "Tyrkysová"), value: "rgba(45, 212, 191, 0.36)" },
  { name: tr("Green", "Zelená"), value: "rgba(74, 222, 128, 0.36)" },
  { name: tr("Brown", "Hnědá"), value: "rgba(180, 130, 90, 0.36)" },
  { name: tr("Gray", "Šedá"), value: "rgba(156, 163, 175, 0.4)" },
];
