import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';

// Keep the native splash until this matching screen is drawn, so no blank frame shows between them.
void SplashScreen.preventAutoHideAsync().catch(() => {});

const native = Platform.OS !== 'web';

export function Splash() {
  const [visible, setVisible] = useState(true);
  const [words] = useState(() => new Animated.Value(0));
  const [cover] = useState(() => new Animated.Value(1));
  const started = useRef(false);

  function start() {
    if (started.current) return;
    started.current = true;
    void SplashScreen.hideAsync().catch(() => {});
    Animated.sequence([
      Animated.timing(words, {
        toValue: 1,
        duration: 350,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: native,
      }),
      Animated.delay(650),
      Animated.timing(cover, { toValue: 0, duration: 300, useNativeDriver: native }),
    ]).start(() => setVisible(false));
  }
  useEffect(() => {
    // Never leave the app covered if the logo fails to report that it loaded.
    const timer = setTimeout(start, 1200);
    return () => clearTimeout(timer);
  }, []);

  if (!visible) return null;
  return (
    <Animated.View
      accessible
      accessibilityLabel="Cozykin Stays"
      style={[StyleSheet.absoluteFill, styles.cover, { opacity: cover }]}
    >
      <Animated.Image
        source={require('../../assets/splash-icon.png')}
        onLoad={start}
        fadeDuration={0}
        style={styles.logo}
      />
      <Animated.View
        style={[
          styles.words,
          {
            opacity: words,
            transform: [
              { translateY: words.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) },
            ],
          },
        ]}
      >
        <Text style={styles.name}>Cozykin Stays</Text>
        <Text style={styles.line}>Find your next home</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cover: {
    backgroundColor: '#0f2942',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  logo: { width: 140, height: 140 },
  // Positioned from the centre so the logo stays exactly where the native splash drew it.
  words: { position: 'absolute', top: '50%', marginTop: 90, alignItems: 'center', gap: 6 },
  name: { color: 'white', fontSize: 28, fontWeight: '800', letterSpacing: -0.6 },
  line: { color: '#2dd4bf', fontSize: 15, fontWeight: '600' },
});
