import { Platform } from "react-native";

export type ThemeMode = "light" | "dark";

export interface ThemePalette {
  mode: ThemeMode;
  bg: string;
  surface: string;
  surfaceElevated: string;
  forest: string;
  forestLight: string;
  lilac: string;
  lilacInk: string;
  ink: string;
  inkMuted: string;
  border: string;
  successBg: string;
  successText: string;
  dangerBg: string;
  dangerText: string;
  warningBg: string;
  warningText: string;
  pillDark: string;
  pillDarkText: string;
}

export const LIGHT_THEME: ThemePalette = {
  mode: "light",
  bg: "#F7F5EE",
  surface: "#FFFFFF",
  surfaceElevated: "#EFECE2",
  forest: "#07473A",
  forestLight: "#0C5E4D",
  lilac: "#E6D5F7",
  lilacInk: "#14171A",
  ink: "#14171A",
  inkMuted: "#5B6168",
  border: "#E2DEC9",
  successBg: "#D9F2E6",
  successText: "#07473A",
  dangerBg: "#FCE2E2",
  dangerText: "#9E1C1C",
  warningBg: "#FEF3C7",
  warningText: "#92400E",
  pillDark: "#14171A",
  pillDarkText: "#F7F5EE",
};

export const DARK_THEME: ThemePalette = {
  mode: "dark",
  bg: "#111315",
  surface: "#181B1E",
  surfaceElevated: "#22262A",
  forest: "#07473A",
  forestLight: "#0E6B58",
  lilac: "#E6D5F7",
  lilacInk: "#111315",
  ink: "#F7F5EE",
  inkMuted: "#A0A7AE",
  border: "#2B3036",
  successBg: "#0D3B2E",
  successText: "#6EE7B7",
  dangerBg: "#3E1818",
  dangerText: "#FCA5A5",
  warningBg: "#3D2B0D",
  warningText: "#FCD34D",
  pillDark: "#1E2226",
  pillDarkText: "#F7F5EE",
};

export const SERIF_FONT = Platform.select({
  ios: "Georgia",
  android: "serif",
  default: "Georgia, 'Times New Roman', serif",
});

export const SANS_FONT = Platform.select({
  ios: "System",
  android: "sans-serif",
  default: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
});
