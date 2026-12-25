import { useEffect, useRef } from "react";
import { useSocket } from "../context/SocketContext";

/**
 * Runs `reload` when the server announces something new for this user (every request
 * change notifies the people in it). A burst of events becomes one reload.
 */
export function useRequestUpdates(reload: () => void, delayMs = 400) {
  const socket = useSocket();
  const latest = useRef(reload);
  latest.current = reload;
  useEffect(() => {
    if (!socket) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onEvent = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => latest.current(), delayMs);
    };
    socket.on("new_notification_received", onEvent);
    return () => {
      if (timer) clearTimeout(timer);
      socket.off("new_notification_received", onEvent);
    };
  }, [socket, delayMs]);
}
