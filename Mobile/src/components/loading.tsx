import { createContext, useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from 'react-native';

// True while any request started through the shared runner is in progress.
export const Busy = createContext(false);

const native = Platform.OS !== 'web';

function useLoop(duration: number, active = true) {
  const [value] = useState(() => new Animated.Value(0));
  const [still, setStill] = useState(false);
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((on) => mounted && setStill(on));
    return () => {
      mounted = false;
    };
  }, []);
  useEffect(() => {
    if (!active || still) return;
    value.setValue(0);
    const loop = Animated.loop(
      Animated.timing(value, {
        toValue: 1,
        duration,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: native,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [active, duration, still, value]);
  return value;
}

// Thin strips following a curve read as one soft highlight without a gradient package.
const sheen = Array.from(
  { length: 20 },
  (_, i) => 0.75 * Math.sin((Math.PI * (i + 0.5)) / 20) ** 2
);

function Bone({
  shift,
  width,
  height,
  tint = '#e2eaeb',
}: {
  shift: Animated.Value;
  width: `${number}%` | number;
  height: number;
  tint?: string;
}) {
  const [size, measure] = useState(300);
  const translateX = shift.interpolate({ inputRange: [0, 1], outputRange: [-140, size] });
  return (
    <View
      onLayout={(e) => measure(e.nativeEvent.layout.width)}
      style={{ width, height, borderRadius: 8, backgroundColor: tint, overflow: 'hidden' }}
    >
      <Animated.View style={[styles.sheen, { transform: [{ translateX }] }]}>
        {sheen.map((opacity, i) => (
          <View key={i} style={{ flex: 1, backgroundColor: 'white', opacity }} />
        ))}
      </Animated.View>
    </View>
  );
}

// Card-shaped placeholders shown until the first response arrives.
export function Skeleton({ count = 3, picture = false }: { count?: number; picture?: boolean }) {
  const shift = useLoop(1200);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading"
      style={{ gap: 14 }}
    >
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={styles.card}>
          {picture && <Bone shift={shift} width="100%" height={120} />}
          <Bone shift={shift} width="35%" height={12} />
          <Bone shift={shift} width="70%" height={20} />
          <Bone shift={shift} width="100%" height={14} />
          <Bone shift={shift} width="55%" height={14} />
          <Bone shift={shift} width="100%" height={44} tint="#d5e6e3" />
        </View>
      ))}
    </View>
  );
}

// Fixed-height strip under the tabs, so content never jumps when loading starts or ends.
export function LoadingBar({ visible }: { visible: boolean }) {
  const shift = useLoop(1100, visible);
  const [width, measure] = useState(400);
  const translateX = shift.interpolate({ inputRange: [0, 1], outputRange: [-width * 0.4, width] });
  return (
    <View
      accessibilityRole={visible ? 'progressbar' : undefined}
      accessibilityLabel={visible ? 'Loading' : undefined}
      onLayout={(e) => measure(e.nativeEvent.layout.width)}
      style={[styles.track, { backgroundColor: visible ? '#cfe7e2' : 'transparent' }]}
    >
      {visible && (
        <Animated.View
          style={{
            width: width * 0.4,
            height: 3,
            backgroundColor: '#096c63',
            transform: [{ translateX }],
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: 'white',
    padding: 18,
    borderRadius: 18,
    gap: 12,
    borderWidth: 1,
    borderColor: '#dfe8e8',
  },
  sheen: { position: 'absolute', top: 0, bottom: 0, width: 140, flexDirection: 'row' },
  track: { height: 3, overflow: 'hidden' },
});
