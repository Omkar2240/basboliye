import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";

interface WaveformBarsProps {
  active: boolean;
  color?: string;
  barCount?: number;
  height?: number;
}

export function WaveformBars({
  active,
  color = "#6EE7B7",
  barCount = 9,
  height = 28,
}: WaveformBarsProps) {
  const anims = useRef(
    Array.from({ length: barCount }, (_, idx) => new Animated.Value(0.25 + (idx % 3) * 0.15))
  ).current;

  useEffect(() => {
    if (!active) {
      anims.forEach((anim, idx) => {
        Animated.timing(anim, {
          toValue: idx % 2 === 0 ? 0.35 : 0.6,
          duration: 240,
          useNativeDriver: true,
        }).start();
      });
      return;
    }

    const loops = anims.map((anim, idx) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(anim, {
            toValue: 1,
            duration: 260 + (idx % 4) * 90,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0.22,
            duration: 260 + (idx % 3) * 80,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ])
      )
    );

    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [active, anims]);

  return (
    <View style={[styles.row, { height }]}>
      {anims.map((scaleY, i) => (
        <Animated.View
          key={i}
          style={[
            styles.bar,
            {
              height,
              backgroundColor: color,
              transform: [{ scaleY }],
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  bar: {
    width: 4,
    borderRadius: 999,
  },
});
