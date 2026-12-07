/** Mid-tone text colors readable on both the light (#fff) and dark (#1b1a1d) editor surface. */
export const TEXT_COLORS: { name: string; value: string }[] = [
  { name: "Gray", value: "#8a8580" },
  { name: "Brown", value: "#a0694b" },
  { name: "Red", value: "#e0453a" },
  { name: "Orange", value: "#e2770f" },
  { name: "Yellow", value: "#c7960a" },
  { name: "Green", value: "#2f9e5a" },
  { name: "Teal", value: "#159a9c" },
  { name: "Blue", value: "#3b82e6" },
  { name: "Purple", value: "#9061f0" },
  { name: "Pink", value: "#d6488f" },
];

/** Translucent highlight colors: tint whatever background is behind them, so both themes work. */
export const HIGHLIGHT_COLORS: { name: string; value: string }[] = [
  { name: "Yellow", value: "rgba(250, 204, 21, 0.4)" },
  { name: "Orange", value: "rgba(251, 146, 60, 0.38)" },
  { name: "Red", value: "rgba(248, 113, 113, 0.38)" },
  { name: "Pink", value: "rgba(244, 114, 182, 0.36)" },
  { name: "Purple", value: "rgba(167, 139, 250, 0.38)" },
  { name: "Blue", value: "rgba(96, 165, 250, 0.38)" },
  { name: "Teal", value: "rgba(45, 212, 191, 0.36)" },
  { name: "Green", value: "rgba(74, 222, 128, 0.36)" },
  { name: "Brown", value: "rgba(180, 130, 90, 0.36)" },
  { name: "Gray", value: "rgba(156, 163, 175, 0.4)" },
];
