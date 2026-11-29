import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useColorScheme } from "react-native";
import { detectExactLocation } from "@/services/location";
import { DARK_THEME, LIGHT_THEME, ThemeMode, ThemePalette } from "@/theme/tokens";
import type { ExtractedIntent, RestaurantOut, TimeContext } from "@/types/food";

interface AppStateContextValue {
  theme: ThemePalette;
  themeMode: ThemeMode;
  toggleTheme: () => void;
  sessionId: string | null;
  setSessionId: (id: string | null) => void;
  transcript: string;
  setTranscript: (text: string) => void;
  intent: ExtractedIntent | null;
  setIntent: (intent: ExtractedIntent | null) => void;
  timeContext: TimeContext | null;
  setTimeContext: (tc: TimeContext | null) => void;
  restaurants: RestaurantOut[];
  setRestaurants: (items: RestaurantOut[]) => void;
  recommendedDishes: string[];
  setRecommendedDishes: (dishes: string[]) => void;
  agentSummary: string | null;
  setAgentSummary: (summary: string | null) => void;
  selectedRestaurant: RestaurantOut | null;
  setSelectedRestaurant: (r: RestaurantOut | null) => void;
  swiggyToken: string | null;
  setSwiggyToken: (token: string | null) => void;
  coords: { latitude: number; longitude: number } | null;
  setCoords: (c: { latitude: number; longitude: number } | null) => void;
  detectedArea: string | null;
  setDetectedArea: (area: string | null) => void;
  locationLoading: boolean;
  locationError: string | null;
  refreshLocation: () => Promise<void>;
  providerNotices: string[];
  setProviderNotices: (notices: string[]) => void;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [themeMode, setThemeMode] = useState<ThemeMode>(
    systemScheme === "dark" ? "dark" : "light"
  );
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<string>("");
  const [intent, setIntent] = useState<ExtractedIntent | null>(null);
  const [timeContext, setTimeContext] = useState<TimeContext | null>(null);
  const [restaurants, setRestaurants] = useState<RestaurantOut[]>([]);
  const [recommendedDishes, setRecommendedDishes] = useState<string[]>([]);
  const [agentSummary, setAgentSummary] = useState<string | null>(null);
  const [selectedRestaurant, setSelectedRestaurant] = useState<RestaurantOut | null>(null);
  const [swiggyToken, setSwiggyToken] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [detectedArea, setDetectedArea] = useState<string | null>(null);
  const [locationLoading, setLocationLoading] = useState<boolean>(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [providerNotices, setProviderNotices] = useState<string[]>([]);

  const refreshLocation = useCallback(async () => {
    setLocationLoading(true);
    setLocationError(null);
    try {
      const result = await detectExactLocation();
      setCoords(result.coords);
      setDetectedArea(result.address);
    } catch (err) {
      setLocationError(
        err instanceof Error ? err.message : "Could not detect your exact location."
      );
    } finally {
      setLocationLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshLocation();
  }, [refreshLocation]);

  const toggleTheme = () => setThemeMode((m) => (m === "light" ? "dark" : "light"));
  const theme = themeMode === "dark" ? DARK_THEME : LIGHT_THEME;

  return (
    <AppStateContext.Provider
      value={{
        theme,
        themeMode,
        toggleTheme,
        sessionId,
        setSessionId,
        transcript,
        setTranscript,
        intent,
        setIntent,
        timeContext,
        setTimeContext,
        restaurants,
        setRestaurants,
        recommendedDishes,
        setRecommendedDishes,
        agentSummary,
        setAgentSummary,
        selectedRestaurant,
        setSelectedRestaurant,
        swiggyToken,
        setSwiggyToken,
        coords,
        setCoords,
        detectedArea,
        setDetectedArea,
        locationLoading,
        locationError,
        refreshLocation,
        providerNotices,
        setProviderNotices,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
}

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error("useAppState must be used inside AppStateProvider");
  return ctx;
}
