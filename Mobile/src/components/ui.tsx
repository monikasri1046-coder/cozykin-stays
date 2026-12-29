import { ReactNode, useContext, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  type ViewInstance,
} from 'react-native';
import { ActiveField } from './FormScroll';
import { Busy } from './loading';

export const colors = {
  ink: '#112d40',
  teal: '#096c63',
  pale: '#e0f4ef',
  gray: '#516879',
  paper: '#f3f6f6',
};
export const s = StyleSheet.create({
  title: { fontSize: 26, fontWeight: '800', color: colors.ink, letterSpacing: -0.8 },
  name: { fontSize: 19, fontWeight: '700', color: colors.ink },
  text: { fontSize: 15, lineHeight: 22, color: colors.gray },
  label: { fontSize: 12, letterSpacing: 1.2, fontWeight: '800', color: colors.teal },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  card: {
    backgroundColor: 'white',
    padding: 18,
    borderRadius: 18,
    gap: 12,
    borderWidth: 1,
    borderColor: '#dfe8e8',
  },
  input: {
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#bfd1d4',
    padding: 13,
    borderRadius: 11,
    backgroundColor: 'white',
    color: colors.ink,
  },
});
export function Card({ children }: { children: ReactNode }) {
  return <View style={s.card}>{children}</View>;
}
export function Btn({
  title,
  onPress,
  light = false,
  disabled = false,
}: {
  title: string;
  onPress: () => unknown;
  light?: boolean;
  disabled?: boolean;
}) {
  const busy = useContext(Busy);
  const [loading, setLoading] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // Only the button that started the request shows a spinner. The rest are disabled meanwhile.
  function press() {
    const result = onPress();
    if (typeof (result as Promise<void> | undefined)?.then !== 'function') return;
    setLoading(true);
    void Promise.resolve(result).finally(() => {
      if (mounted.current) setLoading(false);
    });
  }
  const color = light ? colors.teal : 'white';
  const off = disabled || busy || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy: loading }}
      disabled={off}
      onPress={press}
      style={({ pressed }) => ({
        backgroundColor: light ? colors.pale : colors.teal,
        padding: 13,
        borderRadius: 12,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 8,
        opacity: loading ? 0.85 : off ? 0.5 : pressed ? 0.72 : 1,
      })}
    >
      {loading && <ActivityIndicator size="small" color={color} />}
      <Text style={{ flexShrink: 1, textAlign: 'center', color, fontSize: 15, fontWeight: '700' }}>
        {title}
      </Text>
    </Pressable>
  );
}
export function Input({ label, onFocus, onBlur, ...options }: TextInputProps & { label: string }) {
  const field = useRef<ViewInstance>(null);
  const active = useContext(ActiveField);
  const [focused, setFocused] = useState(false);
  return (
    <View ref={field} collapsable={false} style={{ gap: 5 }}>
      <Text style={[s.text, focused && { color: colors.teal, fontWeight: '700' }]}>{label}</Text>
      <TextInput
        style={[s.input, focused && { borderColor: colors.teal, backgroundColor: '#f7fffd' }]}
        accessibilityLabel={label}
        autoCapitalize="none"
        autoCorrect={false}
        placeholderTextColor="#8fa3ae"
        {...options}
        onFocus={(e) => {
          setFocused(true);
          active.focus(field);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          active.blur(field);
          onBlur?.(e);
        }}
      />
    </View>
  );
}
export function Consent({
  value,
  set,
  text,
}: {
  value: boolean;
  set: (v: boolean) => void;
  text: string;
}) {
  const busy = useContext(Busy);
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: value, disabled: busy }}
      disabled={busy}
      onPress={() => set(!value)}
      style={{ paddingVertical: 8, opacity: busy ? 0.5 : 1 }}
    >
      <Text style={s.text}>
        {value ? '☑  ' : '☐  '}
        {text}
      </Text>
    </Pressable>
  );
}
