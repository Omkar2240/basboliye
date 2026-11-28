import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { AppHeader } from "@/components/AppHeader";
import { ErrorBanner } from "@/components/ErrorBanner";
import { WaveformBars } from "@/components/WaveformBars";
import { useAppState } from "@/context/AppStateContext";
import { ApiClientError, extractIntent, fetchHealth } from "@/services/api";
import { SANS_FONT, SERIF_FONT } from "@/theme/tokens";

const SAMPLE_PROMPTS = [
  "I'm tired and craving something spicy.",
  "Mujhe kuch tasty aur affordable khana hai.",
  "Aaj kuch light khane ka mann hai.",
  "I'm very hungry. Find chicken biryani under ₹250.",
];

export default function HomeScreen() {
  const router = useRouter();
  const {
    theme,
    setTranscript,
    setSessionId,
    setIntent,
    setTimeContext,
    timeContext,
    sessionId,
    setCoords,
    detectedArea,
    setDetectedArea,
  } = useAppState();

  const [locLoading, setLocLoading] = useState(false);

  const requestUserLocation = async () => {
    setLocLoading(true);
    setError(null);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setError({
          title: "Location permission denied",
          message: "Allow location access so basboliye can discover nearby restaurants.",
        });
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
      const places = await Location.reverseGeocodeAsync({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });
      if (places.length > 0) {
        const p = places[0];
        const areaText = [p.subregion || p.district || p.name, p.city]
          .filter(Boolean)
          .join(", ");
        setDetectedArea(areaText || `${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)}`);
      }
    } catch (e) {
      setError({
        title: "Location unavailable",
        message: e instanceof Error ? e.message : "Could not read your GPS location.",
      });
    } finally {
      setLocLoading(false);
    }
  };

  const [manualText, setManualText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{
    title: string;
    message: string;
    actionHint?: string | null;
  } | null>(null);

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 420,
      useNativeDriver: true,
    }).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.06,
          duration: 1400,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1400,
          useNativeDriver: true,
        }),
      ])
    ).start();

    fetchHealth()
      .then((res) => setTimeContext(res.time_context))
      .catch(() => {
        // Live health badge stays hidden if API is offline
      });
  }, [fadeAnim, pulseAnim, setTimeContext]);

  const submitText = async (input: string) => {
    const trimmed = input.trim();
    if (!trimmed) return;
    setError(null);
    setLoading(true);
    try {
      const res = await extractIntent({ text: trimmed, sessionId });
      setTranscript(trimmed);
      setSessionId(res.session_id);
      setIntent(res.intent);
      setTimeContext(res.time_context);
      router.push("/confirm");
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError({
          title: "Could not understand request",
          message: err.message,
          actionHint: err.actionHint,
        });
      } else {
        setError({
          title: "Backend unreachable",
          message: "Could not connect to the basboliye API.",
          actionHint: "Start the FastAPI server and try again.",
        });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={["top"]}>
      <AppHeader onError={setError} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View style={[styles.heroBlock, { opacity: fadeAnim }]}>
            {timeContext ? (
              <View style={[styles.timeChip, { backgroundColor: theme.forest }]}>
                <Ionicons name="time-outline" size={14} color="#E6D5F7" />
                <Text style={styles.timeText}>
                  {timeContext.current_time_readable} · {timeContext.meal_window.replace("_", " ")} (Mumbai)
                </Text>
              </View>
            ) : null}

            <Pressable
              onPress={requestUserLocation}
              disabled={locLoading}
              style={[
                styles.timeChip,
                {
                  backgroundColor: detectedArea ? theme.successBg : theme.surfaceElevated,
                  borderWidth: 1,
                  borderColor: theme.border,
                },
              ]}
            >
              <Ionicons
                name="location-outline"
                size={14}
                color={detectedArea ? theme.successText : theme.ink}
              />
              <Text
                style={[
                  styles.timeText,
                  { color: detectedArea ? theme.successText : theme.ink },
                ]}
              >
                {locLoading ? "Detecting location..." : detectedArea || "Use my location"}
              </Text>
            </Pressable>

            <Text style={[styles.heroTitle, { color: theme.ink }]}>
              What are you craving today?
            </Text>

            <View style={[styles.micCard, { backgroundColor: theme.pillDark }]}>
              <WaveformBars active={true} color="#6EE7B7" barCount={11} height={32} />

              <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
                <Pressable
                  onPress={() => router.push("/voice")}
                  style={({ pressed }) => [
                    styles.micButton,
                    {
                      backgroundColor: theme.lilac,
                      opacity: pressed ? 0.88 : 1,
                    },
                  ]}
                  accessibilityLabel="Start voice input with Sarvam AI"
                >
                  <Ionicons name="mic" size={32} color={theme.lilacInk} />
                </Pressable>
              </Animated.View>

              <Text style={styles.micLabel}>Tap to speak in English, Hindi, Marathi or Hinglish</Text>
            </View>
          </Animated.View>

          {error ? (
            <ErrorBanner
              title={error.title}
              message={error.message}
              actionHint={error.actionHint}
              actionLabel="Retry"
              onAction={() => submitText(manualText)}
            />
          ) : null}

          <View
            style={[
              styles.inputCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.sectionLabel, { color: theme.inkMuted }]}>
              Or type your craving
            </Text>
            <View style={styles.inputRow}>
              <TextInput
                value={manualText}
                onChangeText={setManualText}
                placeholder="e.g. Spicy chicken biryani under ₹250"
                placeholderTextColor={theme.inkMuted}
                style={[
                  styles.textInput,
                  { color: theme.ink, backgroundColor: theme.surfaceElevated },
                ]}
                returnKeyType="send"
                onSubmitEditing={() => submitText(manualText)}
              />
              <Pressable
                onPress={() => submitText(manualText)}
                disabled={loading || !manualText.trim()}
                style={({ pressed }) => [
                  styles.sendBtn,
                  {
                    backgroundColor: theme.forest,
                    opacity: loading || !manualText.trim() ? 0.5 : pressed ? 0.85 : 1,
                  },
                ]}
              >
                {loading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons name="arrow-forward" size={20} color="#FFFFFF" />
                )}
              </Pressable>
            </View>
          </View>

          <View style={styles.samplesBlock}>
            <Text style={[styles.sectionLabel, { color: theme.inkMuted }]}>
              Try saying
            </Text>
            <View style={styles.chipsWrap}>
              {SAMPLE_PROMPTS.map((sample) => (
                <Pressable
                  key={sample}
                  onPress={() => {
                    setManualText(sample);
                    submitText(sample);
                  }}
                  style={({ pressed }) => [
                    styles.sampleChip,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.sampleText, { color: theme.ink }]}>{sample}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    padding: 20,
    gap: 20,
    maxWidth: 680,
    width: "100%",
    alignSelf: "center",
  },
  heroBlock: {
    gap: 16,
    alignItems: "center",
    paddingTop: 8,
  },
  timeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
  },
  timeText: {
    fontFamily: SANS_FONT,
    color: "#F7F5EE",
    fontSize: 12,
    fontWeight: "600",
    textTransform: "capitalize",
  },
  heroTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 34,
    lineHeight: 40,
    fontWeight: "600",
    textAlign: "center",
    letterSpacing: -0.6,
  },
  micCard: {
    width: "100%",
    borderRadius: 28,
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: "center",
    gap: 18,
  },
  micButton: {
    width: 84,
    height: 84,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  micLabel: {
    fontFamily: SANS_FONT,
    color: "#D1D5DB",
    fontSize: 13,
    textAlign: "center",
  },
  inputCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  sectionLabel: {
    fontFamily: SANS_FONT,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  textInput: {
    flex: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: SANS_FONT,
    fontSize: 15,
  },
  sendBtn: {
    width: 46,
    height: 46,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  samplesBlock: {
    gap: 10,
  },
  chipsWrap: {
    gap: 8,
  },
  sampleChip: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  sampleText: {
    fontFamily: SANS_FONT,
    fontSize: 14,
  },
});
