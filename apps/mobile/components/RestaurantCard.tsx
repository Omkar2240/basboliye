import React from "react";
import { Image, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAppState } from "@/context/AppStateContext";
import { SANS_FONT, SERIF_FONT } from "@/theme/tokens";
import type { RestaurantOut } from "@/types/food";

interface RestaurantCardProps {
  restaurant: RestaurantOut;
  onPress: () => void;
}

export function RestaurantCard({ restaurant, onPress }: RestaurantCardProps) {
  const { theme } = useAppState();
  const isOpen = restaurant.status_label === "OPEN";
  const isClosed = restaurant.status_label === "CLOSED";

  const openExternal = (url: string | null) => {
    if (url) Linking.openURL(url);
  };

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: theme.surface,
          borderColor: theme.border,
          transform: [{ scale: pressed ? 0.99 : 1 }],
        },
      ]}
    >
      {restaurant.image_url ? (
        <Image source={{ uri: restaurant.image_url }} style={styles.cover} resizeMode="cover" />
      ) : (
        <View style={[styles.coverPlaceholder, { backgroundColor: theme.forest }]}>
          <Ionicons name="restaurant-outline" size={32} color="#E6D5F7" />
        </View>
      )}

      <View style={styles.body}>
        <View style={styles.topRow}>
          <Text style={[styles.name, { color: theme.ink }]} numberOfLines={1}>
            {restaurant.name}
          </Text>
          <View
            style={[
              styles.statusBadge,
              {
                backgroundColor: isOpen
                  ? theme.successBg
                  : isClosed
                  ? theme.dangerBg
                  : theme.surfaceElevated,
              },
            ]}
          >
            <Text
              style={[
                styles.statusText,
                {
                  color: isOpen
                    ? theme.successText
                    : isClosed
                    ? theme.dangerText
                    : theme.inkMuted,
                },
              ]}
            >
              {restaurant.status_label}
            </Text>
          </View>
        </View>

        <View style={styles.metaRow}>
          {restaurant.rating !== null ? (
            <View style={styles.metaItem}>
              <Ionicons name="star" size={14} color="#F59E0B" />
              <Text style={[styles.metaText, { color: theme.ink }]}>
                {restaurant.rating.toFixed(1)}
              </Text>
            </View>
          ) : null}
          {restaurant.cuisines.length > 0 ? (
            <Text style={[styles.metaText, { color: theme.inkMuted }]} numberOfLines={1}>
              {restaurant.cuisines.slice(0, 3).join(" · ")}
            </Text>
          ) : null}
          {restaurant.distance_km !== null ? (
            <Text style={[styles.metaText, { color: theme.inkMuted }]}>
              {restaurant.distance_km.toFixed(1)} km
            </Text>
          ) : null}
        </View>

        {restaurant.menu_items.length > 0 ? (
          <View style={[styles.menuPreview, { borderTopColor: theme.border }]}>
            {restaurant.menu_items.slice(0, 3).map((item) => {
              const hasBoth =
                item.swiggy_price_inr != null && item.zomato_price_inr != null;
              return (
                <View key={item.id} style={styles.menuItemBlock}>
                  <View style={styles.menuLine}>
                    <Text style={[styles.menuName, { color: theme.ink }]} numberOfLines={1}>
                      {item.name}
                    </Text>
                    {item.price_inr !== null ? (
                      <Text style={[styles.menuPrice, { color: theme.ink }]}>
                        ₹{item.price_inr}
                      </Text>
                    ) : null}
                  </View>
                  {hasBoth ? (
                    <Text style={[styles.compareText, { color: theme.forest }]}>
                      Swiggy ₹{item.swiggy_price_inr} · Zomato ₹{item.zomato_price_inr}
                      {item.cheapest_platform === "swiggy"
                        ? ` · Cheapest: Swiggy (Save ₹${item.savings_inr})`
                        : item.cheapest_platform === "zomato"
                        ? ` · Cheapest: Zomato (Save ₹${item.savings_inr})`
                        : " · Same price"}
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : null}

        <View style={styles.actions}>
          {restaurant.swiggy_url || restaurant.zomato_url || restaurant.google_maps_url ? (
            <>
              {restaurant.swiggy_url ? (
                <Pressable
                  onPress={() => openExternal(restaurant.swiggy_url)}
                  style={({ pressed }) => [
                    styles.platformBtn,
                    { backgroundColor: "#FC8019", opacity: pressed ? 0.85 : 1 },
                  ]}
                >
                  <Text style={styles.platformText}>Swiggy</Text>
                  <Ionicons name="open-outline" size={14} color="#FFFFFF" />
                </Pressable>
              ) : null}
              {restaurant.zomato_url ? (
                <Pressable
                  onPress={() => openExternal(restaurant.zomato_url)}
                  style={({ pressed }) => [
                    styles.platformBtn,
                    { backgroundColor: "#E23744", opacity: pressed ? 0.85 : 1 },
                  ]}
                >
                  <Text style={styles.platformText}>Zomato</Text>
                  <Ionicons name="open-outline" size={14} color="#FFFFFF" />
                </Pressable>
              ) : null}
              {restaurant.google_maps_url ? (
                <Pressable
                  onPress={() => openExternal(restaurant.google_maps_url ?? null)}
                  style={({ pressed }) => [
                    styles.platformBtn,
                    { backgroundColor: theme.forest, opacity: pressed ? 0.85 : 1 },
                  ]}
                >
                  <Text style={styles.platformText}>Maps</Text>
                  <Ionicons name="location-outline" size={14} color="#FFFFFF" />
                </Pressable>
              ) : null}
            </>
          ) : (
            <Text style={[styles.unavailable, { color: theme.inkMuted }]}>
              {restaurant.ordering_link_status || "Ordering link unavailable."}
            </Text>
          )}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    borderWidth: 1,
    overflow: "hidden",
    marginBottom: 14,
  },
  cover: {
    width: "100%",
    height: 150,
  },
  coverPlaceholder: {
    width: "100%",
    height: 110,
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    padding: 16,
    gap: 10,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  name: {
    flex: 1,
    fontFamily: SERIF_FONT,
    fontSize: 20,
    fontWeight: "600",
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusText: {
    fontFamily: SANS_FONT,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
  },
  metaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  metaText: {
    fontFamily: SANS_FONT,
    fontSize: 13,
  },
  menuPreview: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    gap: 8,
  },
  menuItemBlock: {
    gap: 2,
  },
  compareText: {
    fontFamily: SANS_FONT,
    fontSize: 12,
    fontWeight: "600",
  },
  menuLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  menuName: {
    flex: 1,
    fontFamily: SANS_FONT,
    fontSize: 14,
  },
  menuPrice: {
    fontFamily: SANS_FONT,
    fontSize: 14,
    fontWeight: "600",
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 4,
  },
  platformBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
  },
  platformText: {
    fontFamily: SANS_FONT,
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  unavailable: {
    fontFamily: SANS_FONT,
    fontSize: 13,
    fontStyle: "italic",
  },
});
