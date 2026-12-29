import {
  createContext,
  ReactNode,
  RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import { Keyboard, ScrollView, type ScrollViewInstance, type ViewInstance } from 'react-native';

type Field = RefObject<ViewInstance | null>;
// Inputs report focus here so the screen can keep the active field above the keyboard.
export const ActiveField = createContext<{
  focus: (field: Field) => void;
  blur: (field: Field) => void;
}>({
  focus: () => {},
  blur: () => {},
});

const above = 16; // Space kept over the label.
const below = 84; // Leaves room for the button that usually follows a field.

export function FormScroll({
  scroller,
  children,
}: {
  scroller: RefObject<ScrollViewInstance | null>;
  children: ReactNode;
}) {
  const active = useRef<Field | null>(null);
  const offset = useRef(0);
  const viewport = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const reveal = useCallback(
    (delay = 60) => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        const field = active.current?.current;
        const view = scroller.current;
        if (!field || !view || !viewport.current) return;
        view.getNativeScrollRef()?.measureInWindow((_x: number, top: number) => {
          field.measureInWindow((_fx: number, y: number, _w: number, height: number) => {
            const start = y - top;
            const over = start + height + below - viewport.current;
            // The label wins when a tall field cannot fit completely.
            const move =
              start < above || over <= 0
                ? Math.min(0, start - above)
                : Math.min(over, start - above);
            if (Math.abs(move) > 2)
              view.scrollTo({ y: Math.max(0, offset.current + move), animated: true });
          });
        });
      }, delay);
    },
    [scroller]
  );

  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => reveal(80));
    return () => {
      shown.remove();
      clearTimeout(timer.current);
    };
  }, [reveal]);

  const value = useMemo(
    () => ({
      focus: (field: Field) => {
        active.current = field;
        reveal();
      },
      blur: (field: Field) => {
        if (active.current === field) active.current = null;
      },
    }),
    [reveal]
  );

  return (
    <ActiveField.Provider value={value}>
      <ScrollView
        ref={scroller}
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        onScroll={(e) => {
          offset.current = e.nativeEvent.contentOffset.y;
        }}
        onLayout={(e) => {
          // Fires when the keyboard changes the visible height.
          viewport.current = e.nativeEvent.layout.height;
          reveal();
        }}
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 70 }}
      >
        {children}
      </ScrollView>
    </ActiveField.Provider>
  );
}
