// A place in a sheet or on a screen that is filled from anywhere inside it: the fixed footer
// and the title of a sheet belong to the content, but are drawn outside its scrolling part.
import React, { createContext, useContext, useEffect, useId, useLayoutEffect, useState } from "react";

type Held = { owner: string; node: React.ReactNode } | null;
type Slot = { held: Held; set: (h: Held) => void; listen: (f: (h: Held) => void) => () => void };

const makeSlot = (): Slot => {
  const listeners = new Set<(h: Held) => void>();
  const slot: Slot = {
    held: null,
    set: (h) => {
      slot.held = h;
      listeners.forEach((f) => f(h));
    },
    listen: (f) => {
      listeners.add(f);
      return () => void listeners.delete(f);
    },
  };
  return slot;
};

export function createSlot() {
  const Ctx = createContext<Slot | null>(null);

  function Scope({ children }: { children: React.ReactNode }) {
    const [slot] = useState(makeSlot);
    return <Ctx.Provider value={slot}>{children}</Ctx.Provider>;
  }

  /** What is in the slot now, or null. */
  function useFilled(): React.ReactNode {
    const slot = useContext(Ctx);
    const [held, setHeld] = useState<Held>(slot?.held ?? null);
    useLayoutEffect(() => {
      setHeld(slot?.held ?? null);
      return slot?.listen(setHeld);
    }, [slot]);
    return held?.node ?? null;
  }

  /** Shows its children in the slot, or in place when there is none around it. */
  function Fill({ children }: { children: React.ReactNode }) {
    const slot = useContext(Ctx);
    const owner = useId();
    useLayoutEffect(() => slot?.set({ owner, node: children }));
    // When one step of a sheet replaces another, the new content is already in the slot
    useEffect(
      () => () => {
        if (slot?.held?.owner === owner) slot.set(null);
      },
      [slot, owner],
    );
    return slot ? null : <>{children}</>;
  }

  return { Scope, Fill, useFilled };
}
