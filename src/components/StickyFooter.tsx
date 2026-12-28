// Keeps the send button in reach under a donor list that goes on loading: the sheet or
// screen puts <StickyFooterOutlet/> below its ScrollView inside <StickyFooterScope>, and
// <StickyFooter> anywhere inside shows its content there. Without a scope it stays in place.
import React, { createContext, useContext, useEffect, useLayoutEffect, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDesign } from "../theme/redesign";

type Slot = { node: React.ReactNode; set: (n: React.ReactNode) => void; listen: (f: (n: React.ReactNode) => void) => () => void };
const Ctx = createContext<Slot | null>(null);

const makeSlot = (): Slot => {
  const listeners = new Set<(n: React.ReactNode) => void>();
  const slot: Slot = {
    node: null,
    set: (n) => {
      slot.node = n;
      listeners.forEach((f) => f(n));
    },
    listen: (f) => {
      listeners.add(f);
      return () => void listeners.delete(f);
    },
  };
  return slot;
};

export function StickyFooterScope({ children }: { children: React.ReactNode }) {
  const [slot] = useState(makeSlot);
  return <Ctx.Provider value={slot}>{children}</Ctx.Provider>;
}

export function StickyFooterOutlet() {
  const slot = useContext(Ctx);
  const [node, setNode] = useState<React.ReactNode>(slot?.node ?? null);
  useLayoutEffect(() => {
    setNode(slot?.node ?? null);
    return slot?.listen(setNode);
  }, [slot]);
  return node ? <FooterBar testID="lc-sticky-footer">{node}</FooterBar> : null;
}

/** The bar at the bottom of a screen that keeps its main button in reach. */
export function FooterBar({ children, testID }: { children: React.ReactNode; testID?: string }) {
  const d = useDesign();
  const insets = useSafeAreaInsets();
  return (
    <View testID={testID} style={{ backgroundColor: d.surface, borderTopWidth: 1, borderTopColor: d.border, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 + insets.bottom }}>
      {children}
    </View>
  );
}

export default function StickyFooter({ children }: { children: React.ReactNode }) {
  const slot = useContext(Ctx);
  useLayoutEffect(() => slot?.set(children));
  useEffect(() => () => slot?.set(null), [slot]);
  return slot ? null : <>{children}</>;
}
