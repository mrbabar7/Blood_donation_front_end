// Loading the next donors just before the seeker reaches them, in a list that sits inside
// a scrolling screen (a request card, a sheet, a step of a new request). The screen wraps
// its content in <NearEndScope> and spreads `scrollProps` on its ScrollView; the list puts
// `<View ref={end} />` after its last donor.
import React, { createContext, useContext, useEffect, useMemo, useRef } from "react";
import { Dimensions, type View } from "react-native";

type Listener = () => void;
type Scope = { add: (f: Listener) => () => void; scrolled: () => void };
const Near = createContext<Scope | null>(null);
/** How far below the screen the end may be when the next page is asked for. */
const AHEAD = 500;

const makeScope = (): Scope => {
  const listeners = new Set<Listener>();
  return {
    add: (f) => {
      listeners.add(f);
      return () => void listeners.delete(f);
    },
    scrolled: () => listeners.forEach((f) => f()),
  };
};

export function useNearEndScope() {
  return useMemo(() => {
    const scope = makeScope();
    const NearEndScope = ({ children }: { children: React.ReactNode }) => <Near.Provider value={scope}>{children}</Near.Provider>;
    return { NearEndScope, scrollProps: { onScroll: scope.scrolled, scrollEventThrottle: 120 } };
  }, []);
}

export function useNearEnd(onNear: () => void) {
  const scope = useContext(Near);
  const end = useRef<View>(null);
  const call = useRef(onNear);
  call.current = onNear;
  useEffect(
    () =>
      scope?.add(() =>
        end.current?.measureInWindow((_x, y) => {
          if (Number.isFinite(y) && y < Dimensions.get("window").height + AHEAD) call.current();
        }),
      ),
    [scope],
  );
  return end;
}
