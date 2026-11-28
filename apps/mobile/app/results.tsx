import React, { useState } from "react";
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
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { AppHeader } from "@/components/AppHeader";
import { ErrorBanner } from "@/components/ErrorBanner";
import { RestaurantCard } from "@/components/RestaurantCard";
import { useAppState } from "@/context/AppStateContext";
import { ApiClientError, searchRestaurants } from "@/services/api";
import { SANS_FONT, SERIF_FONT } from "@/theme/tokens";

export default function ResultsScreen() {
  const router = useRouter();
  const {
    theme,
    restaurants,
    setRestaurants,
    recommendedDishes,
    setRecommendedDishes,
    agentSummary,
    setAgentSummary,
    setSelectedRestaurant,
    intent,
    sessionId,
    setSessionId,
    setTimeContext,
    providerNotices,
    setProviderNotices,
    swiggyToken,
    coords,
  } = useAppState();

  const [refinement, setRefinement] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{
    title: string;
    message: string;
    actionHint?: string | null;
  } | null>(null);

  const handleRefine = async () => {
    if (!refinement.trim() || !intent) return;
    setError(null);
    setLoading(true);
    try {
      const res = await searchRestaurants({
        sessionId,
        preferences: intent,
        refinementText: refinement.trim(),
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
      setRefinement("");
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError({
          title: "Refinement failed",
          message: err.message,
          actionHint: err.actionHint,
        });
      } else {
        setError({
          title: "Search error",
          message: "Could not refine restaurant search.",
        });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={["top"]}>
      <AppHeader showBack onError={setError} />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View
          style={[
            styles.refineBar,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <TextInput
            value={refinement}
            onChangeText={setRefinement}
            placeholder='Refine: e.g. "Show something cheaper"'
            placeholderTextColor={theme.inkMuted}
            style={[styles.refineInput, { color: theme.ink }]}
            returnKeyType="send"
            onSubmitEditing={handleRefine}
          />
          <Pressable
            onPress={handleRefine}
            disabled={loading || !refinement.trim()}
            style={[
              styles.refineBtn,
              {
                backgroundColor: theme.forest,
                opacity: loading || !refinement.trim() ? 0.5 : 1,
              },
            ]}
          >
            {loading ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="sparkles" size={16} color="#FFFFFF" />
            )}
          </Pressable>
        </View>

        {recommendedDishes.length > 0 ? (
          <View style={styles.dishesBlock}>
            <Text style={[styles.sectionLabel, { color: theme.inkMuted }]}>
              Recommended for you
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.dishesRow}>
                {recommendedDishes.map((dish, idx) => (
                  <View
                    key={`${dish}-${idx}`}
                    style={[styles.dishPill, { backgroundColor: theme.lilac }]}
                  >
                    <Text style={[styles.dishText, { color: theme.lilacInk }]}>{dish}</Text>
                  </View>
                ))}
              </View>
            </ScrollView>
          </View>
        ) : null}

        {agentSummary ? (
          <Text style={[styles.summary, { color: theme.inkMuted }]}>{agentSummary}</Text>
        ) : null}

        {providerNotices.length > 0 ? (
          <View style={[styles.noticeCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
            {providerNotices.map((notice, idx) => (
              <Text key={idx} style={[styles.noticeText, { color: theme.inkMuted }]}>
                • {notice}
              </Text>
            ))}
          </View>
        ) : null}

        {error ? (
          <ErrorBanner
            title={error.title}
            message={error.message}
            actionHint={error.actionHint}
            actionLabel="Retry"
            onAction={handleRefine}
          />
        ) : null}

        {restaurants.length === 0 && !error ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.emptyTitle, { color: theme.ink }]}>
              No matching restaurants found
            </Text>
            <Text style={[styles.emptyBody, { color: theme.inkMuted }]}>
              No restaurants matched these exact filters. Try tapping &quot;Use my location&quot; on Home or adjusting your location and budget.
            </Text>
          </View>
        ) : (
          restaurants.map((restaurant) => (
            <RestaurantCard
              key={restaurant.id}
              restaurant={restaurant}
              onPress={() => {
                setSelectedRestaurant(restaurant);
                router.push(`/restaurant/${encodeURIComponent(restaurant.id)}`);
              }}
            />
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: {
    padding: 20,
    gap: 16,
    maxWidth: 680,
    width: "100%",
    alignSelf: "center",
  },
  refineBar: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 1,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
    gap: 8,
  },
  refineInput: {
    flex: 1,
    fontFamily: SANS_FONT,
    fontSize: 14,
    paddingVertical: 6,
  },
  refineBtn: {
    width: 38,
    height: 38,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  dishesBlock: {
    gap: 8,
  },
  sectionLabel: {
    fontFamily: SANS_FONT,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  dishesRow: {
    flexDirection: "row",
    gap: 8,
  },
  dishPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  dishText: {
    fontFamily: SANS_FONT,
    fontSize: 13,
    fontWeight: "600",
  },
  summary: {
    fontFamily: SANS_FONT,
    fontSize: 14,
    lineHeight: 20,
  },
  noticeCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  noticeText: {
    fontFamily: SANS_FONT,
    fontSize: 12,
    lineHeight: 17,
  },
  emptyCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
    gap: 8,
  },
  emptyTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 22,
    fontWeight: "600",
  },
  emptyBody: {
    fontFamily: SANS_FONT,
    fontSize: 14,
    lineHeight: 20,
  },
});
