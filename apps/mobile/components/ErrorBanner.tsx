import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAppState } from "@/context/AppStateContext";
import { SANS_FONT, SERIF_FONT } from "@/theme/tokens";

interface ErrorBannerProps {
  title: string;
  message: string;
  actionHint?: string | null;
  actionLabel?: string;
  onAction?: () => void;
}

export function ErrorBanner({
  title,
  message,
  actionHint,
  actionLabel,
  onAction,
}: ErrorBannerProps) {
  const { theme } = useAppState();

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.dangerBg,
          borderColor: theme.dangerText + "33",
        },
      ]}
    >
      <View style={styles.header}>
        <Ionicons name="alert-circle" size={20} color={theme.dangerText} />
        <Text style={[styles.title, { color: theme.dangerText }]}>{title}</Text>
      </View>
      <Text style={[styles.message, { color: theme.dangerText }]}>{message}</Text>
      {actionHint ? (
        <Text style={[styles.hint, { color: theme.inkMuted }]}>{actionHint}</Text>
      ) : null}
      {onAction && actionLabel ? (
        <Pressable
          onPress={onAction}
          style={({ pressed }) => [
            styles.btn,
            {
              backgroundColor: theme.lilac,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <Text style={[styles.btnText, { color: theme.lilacInk }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    gap: 8,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  title: {
    fontFamily: SERIF_FONT,
    fontSize: 17,
    fontWeight: "600",
  },
  message: {
    fontFamily: SANS_FONT,
    fontSize: 14,
    lineHeight: 20,
  },
  hint: {
    fontFamily: SANS_FONT,
    fontSize: 13,
    lineHeight: 18,
  },
  btn: {
    alignSelf: "flex-start",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
    marginTop: 4,
  },
  btnText: {
    fontFamily: SANS_FONT,
    fontSize: 14,
    fontWeight: "600",
  },
});
