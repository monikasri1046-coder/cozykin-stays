import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AppState, Text, View } from 'react-native';
import { api, watchChat } from '../api/client';
import { Skeleton } from './loading';
import { Btn, Card, Input, s } from './ui';

export type Run = (job: () => Promise<void>) => Promise<void> | void;
export const Flow = createContext<{
  run: Run;
  go: (screen: string) => void;
  expired: () => void;
  busy: boolean;
}>({
  run: () => {},
  go: () => {},
  expired: () => {},
  busy: false,
});
export const cash = (v: number) => '₹' + Number(v).toLocaleString('en-IN');
export const day = (v: string) => (v ? new Date(v).toLocaleDateString('en-IN') : '');
export const pretty = (k: string) =>
  k.replace(/([A-Z])/g, ' $1').replace(/^./, (v) => v.toUpperCase());
export const snake = (k: string) => k.replace(/[A-Z]/g, (v) => '_' + v.toLowerCase());

export function Resource<T>({
  path,
  children,
  poll = 0,
}: {
  path: string;
  children: (data: T, reload: () => void) => ReactNode;
  poll?: number;
}) {
  const { expired } = useContext(Flow);
  const onExpired = useRef(expired);
  onExpired.current = expired;
  const [state, set] = useState<{ path: string; data?: T; error?: string }>();
  const [version, update] = useState(0);
  const [refreshing, refresh] = useState(false);
  const chat = path.startsWith('/chat/');
  const silent = useCallback(() => update((n) => n + 1), []);
  // Old data stays visible but locked until the new response replaces it. Chats update quietly.
  const reload = useCallback(() => {
    if (!chat) refresh(true);
    silent();
  }, [chat, silent]);
  useEffect(() => {
    if (chat) return watchChat(silent);
  }, [chat, path, silent]);
  useEffect(() => {
    let active = true,
      loading = false;
    async function load() {
      if (loading) return;
      loading = true;
      try {
        const data = await api<T>(path);
        if (active) set({ path, data });
      } catch (e) {
        if (!active) return;
        if (e instanceof Error && e.name === 'SessionExpired') onExpired.current();
        else set({ path, error: e instanceof Error ? e.message : 'Unable to load data.' });
      } finally {
        loading = false;
        if (active) refresh(false);
      }
    }
    void load();
    const timer = poll
      ? setInterval(() => {
          if (AppState.currentState === 'active') void load();
        }, poll)
      : undefined;
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [path, version, poll]);
  if (!state || state.path !== path || (state.error && refreshing)) return <Skeleton count={2} />;
  if (state.error)
    return (
      <Card>
        <Text accessibilityRole="alert" style={s.text}>
          {state.error}
        </Text>
        <Btn title="Try again" light onPress={reload} />
      </Card>
    );
  return (
    <View
      pointerEvents={refreshing ? 'none' : 'auto'}
      aria-busy={refreshing}
      style={{ gap: 14, opacity: refreshing ? 0.5 : 1 }}
    >
      {children(state.data as T, reload)}
    </View>
  );
}

export function List<T extends { id: string }>({
  path,
  children,
  empty = 'No records yet.',
}: {
  path: string;
  children: (row: T, reload: () => void) => ReactNode;
  empty?: string;
}) {
  return (
    <Resource<T[]> path={path}>
      {(rows, reload) =>
        rows.length ? (
          rows.map((row) => <Card key={row.id}>{children(row, reload)}</Card>)
        ) : (
          <Text style={s.text}>{empty}</Text>
        )
      }
    </Resource>
  );
}

type Values = Record<string, string>;
type FormProps = {
  title: string;
  path: string;
  method?: string;
  fields?: string[];
  initial?: Values;
  optional?: string[];
  body?: object | ((v: Values) => object);
  done?: () => void;
  confirm?: boolean;
  choices?: Record<string, string[]>;
  light?: boolean;
};
export function Action({
  title,
  path,
  fields = [],
  method = 'POST',
  initial = {},
  optional = [],
  body,
  done,
  confirm = false,
  choices = {},
  light = false,
}: FormProps) {
  const { run, busy } = useContext(Flow);
  const [values, set] = useState<Values>(initial);
  const [prompt, ask] = useState(false);
  const [success, saved] = useState(false);
  const change = (key: string, value: string) => {
    set((old) => ({ ...old, [key]: value }));
    saved(false);
    ask(false);
  };
  function submit() {
    if (confirm && !prompt) {
      ask(true);
      return;
    }
    return run(async () => {
      ask(false);
      saved(false);
      const data: Values = {};
      for (const key of fields) {
        const value = values[key] ?? '';
        if (!value.trim() && !optional.includes(key))
          throw Error('Enter ' + pretty(key).toLowerCase() + '.');
        if (
          key.endsWith('Date') &&
          (!/^\d{4}-\d{2}-\d{2}$/.test(value) ||
            !Number.isFinite(Date.parse(value)) ||
            new Date(value).toISOString().slice(0, 10) !== value)
        )
          throw Error('Use a valid date in YYYY-MM-DD format.');
        data[key] = key.endsWith('Password') ? value : value.trim();
      }
      const payload = typeof body === 'function' ? body(data) : { ...data, ...body };
      await api(path, method === 'DELETE' ? undefined : payload, method);
      if (method === 'POST') set({});
      saved(true);
      await done?.();
    });
  }
  return (
    <View style={{ gap: 10 }}>
      {fields.map((k) =>
        choices[k] ? (
          <View key={k} style={{ gap: 6 }}>
            <Text style={s.text}>{pretty(k)}</Text>
            <View style={s.row}>
              {choices[k].map((item) => (
                <Btn
                  key={item}
                  title={item}
                  light={values[k] !== item}
                  onPress={() => change(k, item)}
                />
              ))}
            </View>
          </View>
        ) : (
          <Input
            key={k}
            label={
              pretty(k) +
              (k.endsWith('Date') ? ' · YYYY-MM-DD' : '') +
              (optional.includes(k) ? ' (optional)' : '')
            }
            value={values[k] ?? ''}
            secureTextEntry={k.endsWith('Password')}
            onChangeText={(v) => change(k, v)}
            keyboardType={/Rating$|Budget$|^amount$/.test(k) ? 'decimal-pad' : 'default'}
          />
        )
      )}
      <Btn
        title={prompt ? 'Confirm · ' + title : title}
        disabled={busy}
        light={light && !prompt}
        onPress={submit}
      />
      {prompt && <Btn title="Go back" light onPress={() => ask(false)} />}
      {success && (
        <Text accessibilityLiveRegion="polite" style={s.label}>
          Saved
        </Text>
      )}
    </View>
  );
}
