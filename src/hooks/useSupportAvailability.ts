import { useCallback, useRef, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { useSocket } from "../context/SocketContext";
import { SupportState, watchSupport } from "../utils/supportAvailability";

/** Live support availability while the screen is in front, asked again when the app returns to it. */
export function useSupportAvailability() {
  const socket = useSocket();
  const [state, setState] = useState<SupportState>("checking");
  const watch = useRef<ReturnType<typeof watchSupport> | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!socket) {
        setState("unknown");
        return;
      }
      const w = watchSupport(socket, setState);
      watch.current = w;
      const app = AppState.addEventListener("change", (s) => { if (s === "active") w.check(); });
      return () => {
        app.remove();
        w.stop();
        watch.current = null;
      };
    }, [socket]),
  );

  return { state, check: useCallback(() => watch.current?.check(), []) };
}
