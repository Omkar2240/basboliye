import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { AppHeader } from "@/components/AppHeader";
import { ErrorBanner } from "@/components/ErrorBanner";
import { useAppState } from "@/context/AppStateContext";
import { ApiClientError, searchRestaurants } from "@/services/api";
import { SANS_FONT, SERIF_FONT } from "@/theme/tokens";
import type { ExtractedIntent, FoodPreference, HungerLevel, MealType } from "@/types/food";

export default function ConfirmScreen() {
  const router = useRouter();
  const {
    theme,
    intent,
    setIntent,
    sessionId,
    setSessionId,
    setRestaurants,
    setRecommendedDishes,
    setAgentSummary,
    setTimeContext,
    setProviderNotices,
    swiggyToken,
    coords,
    detectedArea,
  } = useAppState();

  const [clarificationAnswer, setClarificationAnswer] = useState("");
  const [skipClarification, setSkipClarification] = useState(false);
  const [budgetInput, setBudgetInput] = useState(
    intent?.budget_inr ? String(intent.budget_inr) : ""
  );
  const [locationInput, setLocationInput] = useState(intent?.location ?? detectedArea ?? "");

  useEffect(() => {
    if (!locationInput && detectedArea) {
      setLocationInput(detectedArea);
    }
  }, [detectedArea, locationInput]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{
    title: string;
    message: string;
    actionHint?: string | null;
  } | null>(null);

  if (!intent) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={["top"]}>
        <AppHeader showBack />
        <View style={styles.emptyWrap}>
          <ErrorBanner
            title="No preferences yet"
            message="Start by speaking or typing what you feel like eating."
            actionLabel="Go Home"
            onAction={() => router.replace("/")}
          />
        </View>
      </SafeAreaView>
    );
  }

  const updateField = <K extends keyof ExtractedIntent>(key: K, value: ExtractedIntent[K]) => {
    setIntent({ ...intent, [key]: value });
  };

  const handleFindFood = async () => {
    setError(null);
    setLoading(true);
    const updatedPrefs: ExtractedIntent = {
      ...intent,
      budget_inr: budgetInput.trim() ? Number(budgetInput.trim()) || null : null,
      location: locationInput.trim() || null,
    };
    setIntent(updatedPrefs);

    try {
      const res = await searchRestaurants({
        sessionId,
        preferences: updatedPrefs,
        refinementText:
          !skipClarification && clarificationAnswer.trim()
            ? clarificationAnswer.trim()
            : null,
        swiggyToken,
        latitude: coords?.latitude ?? null,
        longitude: coords?.longitude ?? null,
      });
      setSessionId(res.session_id);
      setRestaurants(res.restaurants);
      setRecommendedDishes(res.recommended_dishes);
      setAgentSummary(res.agent_summary);
      setTimeContext(res.time_context);
      setProviderNotices(res.provider_notices ?? []);
      router.push("/results");
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError({
          title: err.code === "SWIGGY_AUTH_REQUIRED" ? "Swiggy not connected" : "Search failed",
          message: err.message,
          actionHint: err.actionHint,
        });
      } else {
        setError({
          title: "Search error",
          message: "Could not reach the restaurant search service.",
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const foodPrefs: FoodPreference[] = ["veg", "non_veg", "egg", "vegan"];
  const hungerLevels: HungerLevel[] = ["low", "medium", "high"];
  const mealTypes: MealType[] = ["breakfast", "lunch", "snacks", "dinner", "late_night"];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={["top"]}>
      <AppHeader showBack onError={setError} />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={[styles.title, { color: theme.ink }]}>Confirm your preferences</Text>

        {intent.ambiguous_fields.length > 0 ? (
          <View style={[styles.warnCard, { backgroundColor: theme.warningBg }]}>
            <Text style={[styles.warnTitle, { color: theme.warningText }]}>
              Quick check
            </Text>
            {intent.ambiguous_fields.map((amb, idx) => (
              <Text key={idx} style={[styles.warnText, { color: theme.warningText }]}>
                {amb.question} (heard: {amb.detected_value})
              </Text>
            ))}
          </View>
        ) : null}

        {intent.clarification_question && !skipClarification ? (
          <View style={[styles.clarifyCard, { backgroundColor: theme.forest }]}>
            <Text style={styles.clarifyLabel}>ONE QUICK QUESTION</Text>
            <Text style={styles.clarifyQuestion}>{intent.clarification_question}</Text>
            <TextInput
              value={clarificationAnswer}
              onChangeText={setClarificationAnswer}
              placeholder="Type your answer..."
              placeholderTextColor="#9CA3AF"
              style={styles.clarifyInput}
            />
            <Pressable
              onPress={() => setSkipClarification(true)}
              style={styles.skipBtn}
            >
              <Text style={styles.skipText}>Skip</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.label, { color: theme.inkMuted }]}>Food preference</Text>
          <View style={styles.chipRow}>
            {foodPrefs.map((pref) => {
              const active = intent.food_preference === pref;
              return (
                <Pressable
                  key={pref}
                  onPress={() => updateField("food_preference", active ? null : pref)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? theme.forest : theme.surfaceElevated,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <Text style={[styles.chipText, { color: active ? "#FFFFFF" : theme.ink }]}>
                    {pref.replace("_", " ")}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.label, { color: theme.inkMuted }]}>Hunger level</Text>
          <View style={styles.chipRow}>
            {hungerLevels.map((lvl) => {
              const active = intent.hunger_level === lvl;
              return (
                <Pressable
                  key={lvl}
                  onPress={() => updateField("hunger_level", active ? null : lvl)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? theme.forest : theme.surfaceElevated,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <Text style={[styles.chipText, { color: active ? "#FFFFFF" : theme.ink }]}>
                    {lvl}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.label, { color: theme.inkMuted }]}>Meal type</Text>
          <View style={styles.chipRow}>
            {mealTypes.map((mt) => {
              const active = intent.meal_type === mt;
              return (
                <Pressable
                  key={mt}
                  onPress={() => updateField("meal_type", active ? null : mt)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? theme.forest : theme.surfaceElevated,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <Text style={[styles.chipText, { color: active ? "#FFFFFF" : theme.ink }]}>
                    {mt.replace("_", " ")}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.twoCol}>
            <View style={styles.col}>
              <Text style={[styles.label, { color: theme.inkMuted }]}>Budget (₹)</Text>
              <TextInput
                value={budgetInput}
                onChangeText={setBudgetInput}
                keyboardType="numeric"
                placeholder="e.g. 250"
                placeholderTextColor={theme.inkMuted}
                style={[
                  styles.fieldInput,
                  { color: theme.ink, backgroundColor: theme.surfaceElevated },
                ]}
              />
            </View>
            <View style={styles.col}>
              <Text style={[styles.label, { color: theme.inkMuted }]}>Location</Text>
              <TextInput
                value={locationInput}
                onChangeText={setLocationInput}
                placeholder="e.g. Bandra West"
                placeholderTextColor={theme.inkMuted}
                style={[
                  styles.fieldInput,
                  { color: theme.ink, backgroundColor: theme.surfaceElevated },
                ]}
              />
            </View>
          </View>

          {intent.cravings.length > 0 || intent.cuisine_preference.length > 0 ? (
            <>
              <Text style={[styles.label, { color: theme.inkMuted }]}>CRAVINGS & CUISINES</Text>
              <View style={styles.chipRow}>
                {[...intent.cravings, ...intent.cuisine_preference].map((tag, idx) => (
                  <View
                    key={`${tag}-${idx}`}
                    style={[
                      styles.chip,
                      { backgroundColor: theme.lilac, borderColor: "transparent" },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: theme.lilacInk }]}>{tag}</Text>
                  </View>
                ))}
              </View>
            </>
          ) : null}
        </View>

        {error ? (
          <ErrorBanner
            title={error.title}
            message={error.message}
            actionHint={error.actionHint}
            actionLabel="Retry"
            onAction={handleFindFood}
          />
        ) : null}

        <Pressable
          onPress={handleFindFood}
          disabled={loading}
          style={({ pressed }) => [
            styles.cta,
            { backgroundColor: theme.lilac, opacity: loading ? 0.7 : pressed ? 0.88 : 1 },
          ]}
        >
          {loading ? (
            <ActivityIndicator size="small" color={theme.lilacInk} />
          ) : (
            <Text style={[styles.ctaText, { color: theme.lilacInk }]}>Find Food</Text>
          )}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  emptyWrap: { padding: 20 },
  scroll: {
    padding: 20,
    gap: 16,
    maxWidth: 680,
    width: "100%",
    alignSelf: "center",
  },
  title: {
    fontFamily: SERIF_FONT,
    fontSize: 28,
    fontWeight: "600",
  },
  warnCard: {
    borderRadius: 18,
    padding: 14,
    gap: 4,
  },
  warnTitle: {
    fontFamily: SANS_FONT,
    fontSize: 13,
    fontWeight: "700",
  },
  warnText: {
    fontFamily: SANS_FONT,
    fontSize: 13,
  },
  clarifyCard: {
    borderRadius: 24,
    padding: 18,
    gap: 10,
  },
  clarifyLabel: {
    fontFamily: SANS_FONT,
    fontSize: 11,
    fontWeight: "700",
    color: "#E6D5F7",
    letterSpacing: 1,
  },
  clarifyQuestion: {
    fontFamily: SERIF_FONT,
    fontSize: 20,
    color: "#FFFFFF",
  },
  clarifyInput: {
    backgroundColor: "#FFFFFF",
    color: "#14171A",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontFamily: SANS_FONT,
    fontSize: 15,
  },
  skipBtn: {
    alignSelf: "flex-end",
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  skipText: {
    fontFamily: SANS_FONT,
    color: "#E6D5F7",
    fontSize: 13,
    fontWeight: "600",
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  label: {
    fontFamily: SANS_FONT,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    marginTop: 4,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontFamily: SANS_FONT,
    fontSize: 13,
    fontWeight: "600",
    textTransform: "capitalize",
  },
  twoCol: {
    flexDirection: "row",
    gap: 12,
  },
  col: {
    flex: 1,
    gap: 6,
  },
  fieldInput: {
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: SANS_FONT,
    fontSize: 15,
  },
  cta: {
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  ctaText: {
    fontFamily: SANS_FONT,
    fontSize: 16,
    fontWeight: "700",
  },
});
