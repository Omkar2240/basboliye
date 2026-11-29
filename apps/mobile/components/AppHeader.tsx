import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useAppState } from "@/context/AppStateContext";
import { fetchSwiggyOAuthStatus, startSwiggyOAuth } from "@/services/api";
import { SANS_FONT, SERIF_FONT } from "@/theme/tokens";
import { WaveformBars } from "@/components/WaveformBars";

WebBrowser.maybeCompleteAuthSession();

interface AppHeaderProps {
  showBack?: boolean;
  onError?: (err: { title: string; message: string; actionHint?: string | null }) => void;
}

export function AppHeader({ showBack = false, onError }: AppHeaderProps) {
  const router = useRouter();
  const { theme, themeMode, toggleTheme, swiggyToken, setSwiggyToken } = useAppState();
  const [connecting, setConnecting] = useState(false);

  useEffect(() => {
    if (!swiggyToken) {
      fetchSwiggyOAuthStatus()
        .then((res) => {
          if (res.connected && res.access_token) {
            setSwiggyToken(res.access_token);
          }
        })
        .catch(() => {});
    }
  }, [swiggyToken, setSwiggyToken]);

  const handleSwiggyConnect = async () => {
    setConnecting(true);
    try {
      const { authorize_url, state } = await startSwiggyOAuth();
      await WebBrowser.openBrowserAsync(authorize_url);

      // Poll status so Web (where openBrowserAsync resolves immediately) and mobile both pick up the callback
      for (let attempt = 0; attempt < 60; attempt++) {
        const statusRes = await fetchSwiggyOAuthStatus(state);
        if (statusRes.connected && statusRes.access_token) {
          setSwiggyToken(statusRes.access_token);
          return;
        }
        await new Promise((r) => setTimeout(r, 1500));
      }

      onError?.({
        title: "Swiggy login timed out",
        message: "Swiggy OAuth did not complete within 90 seconds.",
        actionHint: "Complete phone + OTP login on the Swiggy tab until you see 'Swiggy Connected!'.",
      });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Could not complete Swiggy OAuth.";
      onError?.({
        title: "Swiggy OAuth failed",
        message: msg,
        actionHint: "Complete the Swiggy login in the browser prompt and try again.",
      });
    } finally {
      setConnecting(false);
    }
  };

  return (
    <View style={[styles.container, { borderBottomColor: theme.border }]}>
      <View style={styles.left}>
        {showBack ? (
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [
              styles.iconBtn,
              {
                backgroundColor: theme.surfaceElevated,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={18} color={theme.ink} />
          </Pressable>
        ) : (
          <View style={[styles.logoBadge, { backgroundColor: theme.forest }]}>
            <WaveformBars active={false} color="#E6D5F7" barCount={4} height={14} />
          </View>
        )}
        <Text style={[styles.brand, { color: theme.ink }]}>basboliye</Text>
      </View>

      <View style={styles.right}>
        <Pressable
          onPress={handleSwiggyConnect}
          disabled={connecting}
          style={({ pressed }) => [
            styles.swiggyPill,
            {
              backgroundColor: swiggyToken ? theme.successBg : theme.surfaceElevated,
              borderColor: theme.border,
              opacity: pressed || connecting ? 0.8 : 1,
            },
          ]}
        >
          <View
            style={[
              styles.dot,
              { backgroundColor: swiggyToken ? "#10B981" : "#F59E0B" },
            ]}
          />
          <Text
            style={[
              styles.swiggyText,
              { color: swiggyToken ? theme.successText : theme.ink },
            ]}
          >
            {swiggyToken ? "Swiggy" : connecting ? "Waiting..." : "Connect"}
          </Text>
        </Pressable>

        <Pressable
          onPress={toggleTheme}
          style={({ pressed }) => [
            styles.iconBtn,
            {
              backgroundColor: theme.surfaceElevated,
              opacity: pressed ? 0.75 : 1,
            },
          ]}
          accessibilityLabel="Toggle light or dark theme"
        >
          <Ionicons
            name={themeMode === "dark" ? "sunny" : "moon"}
            size={18}
            color={theme.ink}
          />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  left: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  logoBadge: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  brand: {
    fontFamily: SERIF_FONT,
    fontSize: 22,
    fontWeight: "600",
    letterSpacing: -0.4,
  },
  right: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  swiggyPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  swiggyText: {
    fontFamily: SANS_FONT,
    fontSize: 13,
    fontWeight: "600",
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
});
