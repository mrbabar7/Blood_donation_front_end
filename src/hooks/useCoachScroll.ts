import { useCallback, useMemo, useRef } from "react";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";

export type CoachScroller = { by: (dy: number) => void; toTop: () => void };

/** Lets guidance bring a control into view: spread `props` on the ScrollView, FlatList or SectionList. */
export function useCoachScroll() {
  const node = useRef<any>(null);
  const y = useRef(0);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    y.current = e.nativeEvent.contentOffset.y;
  }, []);
  const ref = useCallback((n: any) => {
    node.current = n;
  }, []);
  const scroller = useMemo<CoachScroller>(() => {
    const to = (offset: number) => {
      const n = node.current;
      const target = n?.scrollToOffset || n?.scrollTo ? n : n?.getScrollResponder?.();
      if (target?.scrollToOffset) target.scrollToOffset({ offset, animated: true });
      else target?.scrollTo?.({ y: offset, animated: true });
    };
    return { by: (dy) => to(Math.max(0, y.current + dy)), toTop: () => to(0) };
  }, []);
  return { scroller, props: { ref, onScroll, scrollEventThrottle: 32 } };
}
