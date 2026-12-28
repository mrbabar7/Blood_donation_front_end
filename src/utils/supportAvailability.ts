// Whether a support agent can take a call right now, as the server says it (backend
// services/supportAvailability.js). The app never works it out or remembers it: with no
// connection or no answer it is "unknown", never "available".

/** What the server answers, plus "checking" while we wait for it. */
export type SupportState = "checking" | "available" | "busy" | "unavailable" | "disabled" | "unknown";

const FROM_SERVER: SupportState[] = ["available", "busy", "unavailable", "disabled"];
export const supportState = (sent: unknown): SupportState => (FROM_SERVER.includes(sent as SupportState) ? (sent as SupportState) : "unknown");

/** How long to wait for an answer, and how often to ask again so a connection that died quietly is noticed. */
export const ANSWER_MS = 8000;
export const RECHECK_MS = 20000;

export type SupportSocket = {
  connected: boolean;
  connect: () => unknown;
  on: (event: string, fn: (...args: any[]) => void) => unknown;
  off: (event: string, fn: (...args: any[]) => void) => unknown;
  emit: (event: string, ...args: any[]) => unknown;
};

/** Follows availability while Help Center is on screen. `check` asks again; `stop` ends it. */
export function watchSupport(socket: SupportSocket, onState: (s: SupportState) => void) {
  let asked = 0;
  let waiting: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  const settle = (s: SupportState) => {
    clearTimeout(waiting);
    if (!stopped) onState(s);
  };
  const ask = () => {
    const mine = ++asked;
    clearTimeout(waiting);
    waiting = setTimeout(() => { asked += 1; settle("unknown"); }, ANSWER_MS);
    // Not connected yet: the "connect" event asks, within the same wait.
    if (socket.connected) socket.emit("support_call:watch", {}, (r: { state?: string } | null) => { if (mine === asked) settle(supportState(r?.state)); });
  };
  const check = () => {
    onState("checking");
    if (!socket.connected) socket.connect();
    ask();
  };
  const onConnect = () => { onState("checking"); ask(); };
  const onDisconnect = () => { asked += 1; settle("unknown"); };
  const onChange = (p: { state?: string } | null) => settle(supportState(p?.state));

  socket.on("connect", onConnect);
  socket.on("disconnect", onDisconnect);
  socket.on("support_call:availability", onChange);
  onState("checking");
  ask();
  const again = setInterval(() => { if (socket.connected) ask(); }, RECHECK_MS);

  return {
    check,
    stop: () => {
      stopped = true;
      asked += 1;
      clearTimeout(waiting);
      clearInterval(again);
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("support_call:availability", onChange);
      if (socket.connected) socket.emit("support_call:unwatch");
    },
  };
}
