import React from "react";
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { AppHeader } from "@/components/AppHeader";
import { ErrorBanner } from "@/components/ErrorBanner";
import { useAppState } from "@/context/AppStateContext";
import { SANS_FONT, SERIF_FONT } from "@/theme/tokens";

export default function RestaurantDetailsScreen() {
  const router = useRouter();
  const { theme, selectedRestaurant } = useAppState();

  if (!selectedRestaurant) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={["top"]}>
        <AppHeader showBack />
        <View style={styles.pad}>
          <ErrorBanner
            title="Restaurant not selected"
            message="Choose a restaurant from the results list."
            actionLabel="Back"
            onAction={() => router.back()}
          />
        </View>
      </SafeAreaView>
    );
  }

  const r = selectedRestaurant;
  const isOpen = r.status_label === "OPEN";
  const isClosed = r.status_label === "CLOSED";

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={["top"]}>
      <AppHeader showBack />
      <ScrollView contentContainerStyle={styles.scroll}>
        {r.image_url ? (
          <Image source={{ uri: r.image_url }} style={styles.heroImg} resizeMode="cover" />
        ) : (
          <View style={[styles.heroPlaceholder, { backgroundColor: theme.forest }]}>
            <Ionicons name="restaurant-outline" size={40} color="#E6D5F7" />
          </View>
        )}

        <View style={styles.headerBlock}>
          <View style={styles.titleRow}>
            <Text style={[styles.name, { color: theme.ink }]}>{r.name}</Text>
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
                {r.status_label}
              </Text>
            </View>
          </View>

          <Text style={[styles.meta, { color: theme.inkMuted }]}>
            {[
              r.rating !== null ? `★ ${r.rating.toFixed(1)}` : null,
              r.cuisines.join(" · ") || null,
              r.area || null,
              r.distance_km !== null ? `${r.distance_km.toFixed(1)} km` : null,
            ]
              .filter(Boolean)
              .join("   ")}
          </Text>

          <View style={styles.actionsRow}>
            {r.swiggy_url ? (
              <Pressable
                onPress={() => Linking.openURL(r.swiggy_url!)}
                style={[styles.orderBtn, { backgroundColor: "#FC8019" }]}
              >
                <Text style={styles.orderBtnText}>Open Swiggy</Text>
                <Ionicons name="open-outline" size={16} color="#FFFFFF" />
              </Pressable>
            ) : null}

            {r.zomato_url ? (
              <Pressable
                onPress={() => Linking.openURL(r.zomato_url!)}
                style={[styles.orderBtn, { backgroundColor: "#E23744" }]}
              >
                <Text style={styles.orderBtnText}>Open Zomato</Text>
                <Ionicons name="open-outline" size={16} color="#FFFFFF" />
              </Pressable>
            ) : null}

            {!r.swiggy_url && !r.zomato_url ? (
              <Text style={[styles.unavailable, { color: theme.inkMuted }]}>
                {r.ordering_link_status || "Ordering link unavailable."}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={[styles.menuSection, { borderTopColor: theme.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.ink }]}>Menu</Text>
          {r.menu_items.length === 0 ? (
            <Text style={[styles.unavailable, { color: theme.inkMuted }]}>
              No menu items returned by provider.
            </Text>
          ) : (
            r.menu_items.map((item) => (
              <View
                key={item.id}
                style={[
                  styles.menuCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <View style={styles.menuInfo}>
                  <Text style={[styles.menuName, { color: theme.ink }]}>{item.name}</Text>
                  {item.description ? (
                    <Text style={[styles.menuDesc, { color: theme.inkMuted }]} numberOfLines={2}>
                      {item.description}
                    </Text>
                  ) : null}
                  {item.price_inr !== null ? (
                    <Text style={[styles.menuPrice, { color: theme.forest }]}>
                      ₹{item.price_inr}
                    </Text>
                  ) : null}
                </View>
                {item.image_url ? (
                  <Image source={{ uri: item.image_url }} style={styles.menuImg} />
                ) : null}
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  pad: { padding: 20 },
  scroll: {
    maxWidth: 680,
    width: "100%",
    alignSelf: "center",
    paddingBottom: 32,
  },
  heroImg: {
    width: "100%",
    height: 220,
  },
  heroPlaceholder: {
    width: "100%",
    height: 150,
    alignItems: "center",
    justifyContent: "center",
  },
  headerBlock: {
    padding: 20,
    gap: 10,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  name: {
    flex: 1,
    fontFamily: SERIF_FONT,
    fontSize: 28,
    fontWeight: "600",
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  statusText: {
    fontFamily: SANS_FONT,
    fontSize: 12,
    fontWeight: "700",
  },
  meta: {
    fontFamily: SANS_FONT,
    fontSize: 14,
  },
  actionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 6,
  },
  orderBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 999,
  },
  orderBtnText: {
    fontFamily: SANS_FONT,
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  unavailable: {
    fontFamily: SANS_FONT,
    fontSize: 14,
    fontStyle: "italic",
  },
  menuSection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    padding: 20,
    gap: 12,
  },
  sectionTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 22,
    fontWeight: "600",
  },
  menuCard: {
    flexDirection: "row",
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 12,
    alignItems: "center",
  },
  menuInfo: {
    flex: 1,
    gap: 4,
  },
  menuName: {
    fontFamily: SANS_FONT,
    fontSize: 16,
    fontWeight: "600",
  },
  menuDesc: {
    fontFamily: SANS_FONT,
    fontSize: 13,
    lineHeight: 18,
  },
  menuPrice: {
    fontFamily: SANS_FONT,
    fontSize: 15,
    fontWeight: "700",
    marginTop: 2,
  },
  menuImg: {
    width: 72,
    height: 72,
    borderRadius: 14,
  },
});
