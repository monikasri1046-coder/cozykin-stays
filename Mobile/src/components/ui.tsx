import { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';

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
  onPress: () => void;
  light?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: light ? colors.pale : colors.teal,
        padding: 13,
        borderRadius: 12,
        opacity: disabled ? 0.5 : pressed ? 0.72 : 1,
      })}
    >
      <Text
        style={{
          textAlign: 'center',
          color: light ? colors.teal : 'white',
          fontSize: 15,
          fontWeight: '700',
        }}
      >
        {title}
      </Text>
    </Pressable>
  );
}
export function Input({ label, ...options }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 5 }}>
      <Text style={s.text}>{label}</Text>
      <TextInput
        style={s.input}
        accessibilityLabel={label}
        autoCapitalize="none"
        autoCorrect={false}
        {...options}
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
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: value }}
      onPress={() => set(!value)}
      style={{ paddingVertical: 8 }}
    >
      <Text style={s.text}>
        {value ? '☑  ' : '☐  '}
        {text}
      </Text>
    </Pressable>
  );
}
