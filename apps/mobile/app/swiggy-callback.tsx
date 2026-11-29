import React, { useEffect, useState } from "react";
import { ActivityIndicator, Platform, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ErrorBanner } from "@/components/ErrorBanner";
import { useAppState } from "@/context/AppStateContext";
import { exchangeSwiggyToken } from "@/services/api";
import { SANS_FONT, SERIF_FONT } from "@/theme/tokens";

export default function SwiggyCallbackScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    code?: string;
    state?: string;
    error?: string;
  }>();
  const { theme, setSwiggyToken } = useAppState();
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (params.error) {
      setErrMsg(String(params.error));
      return;
    }
    if (!params.code) {
      setErrMsg("Missing OAuth authorization code.");
      return;
    }

    exchangeSwiggyToken({
      code: String(params.code),
      state: params.state ? String(params.state) : undefined,
    })
      .then((res) => {
        setSwiggyToken(res.access_token);
        setDone(true);
        if (Platform.OS === "web" && typeof window !== "undefined") {
          setTimeout(() => {
            window.close();
          }, 500);
        } else if (router.canGoBack()) {
          router.back();
        } else {
          router.replace("/");
        }
      })
      .catch((e) => {
        setErrMsg(e instanceof Error ? e.message : "Swiggy token exchange failed.");
      });
  }, [params, router, setSwiggyToken]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]}>
      <View style={styles.center}>
        {errMsg ? (
          <ErrorBanner
            title="Swiggy connection failed"
            message={errMsg}
            actionLabel="Back Home"
            onAction={() => router.replace("/")}
          />
        ) : done ? (
          <>
            <Text style={[styles.title, { color: theme.forest }]}>Swiggy Connected!</Text>
            <Text style={[styles.text, { color: theme.inkMuted }]}>
              You can close this window and return to basboliye.
            </Text>
          </>
        ) : (
          <>
            <ActivityIndicator size="large" color={theme.forest} />
            <Text style={[styles.text, { color: theme.ink }]}>Connecting Swiggy...</Text>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24, gap: 12 },
  title: { fontFamily: SERIF_FONT, fontSize: 26, fontWeight: "600", textAlign: "center" },
  text: { fontFamily: SANS_FONT, fontSize: 15, textAlign: "center" },
});
