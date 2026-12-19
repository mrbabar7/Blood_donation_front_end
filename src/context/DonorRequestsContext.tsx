import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { seekerApi } from "../api/seeker";
import { apiError } from "../api/client";
import { useAuth } from "./AuthContext";
import { useSocket } from "./SocketContext";
import type { RequestStatus } from "../utils/requestLifecycle";

// Shared "direct request" state for the seeker flow. Seeker Home, Guided
// Search / Donors List and Donor Profile each hold their own copy of a donor
// (fetched separately), so a request sent from one of them used to leave the
// others showing a stale "Notify" button until a manual refresh. This context
// is the single place a request outcome is written; every screen overlays it
// on top of whatever its own fetch returned (see `mergeStatuses`).
//
// It also owns the per-donor "Notifying…" flag, so a pending request disables
// only the card being acted on — never the whole list — and the same card
// stays in that state on any other screen showing the same donor.

// The status of the seeker's latest request to a donor is the SERVER's canonical
// DonationRequest.status (see utils/requestLifecycle.ts); the app never invents one.
// "cancelled_by_seeker" is a legacy value: `setStatus` / `mergeStatuses` turn it into `null`
// (the normal "Notify" state). Closed states such as "expired" / "released" are kept so the
// card can offer "Re-notify".
export type DonorRequestStatus = RequestStatus | null;

type Override = { status: DonorRequestStatus; requestId: string | null; at: number };

export type SendResult =
  | { ok: true; requestId: string | null }
  | { ok: false; requiresAddress: boolean; message: string; retryable?: boolean };

export type PendingNotify = { donorId: string; bloodType: string; createdAt: number };

type Ctx = {
  pendingNotify: PendingNotify | null;
  queuePendingNotify: (donorId: string, bloodType: string) => void;
  clearPendingNotify: () => void;
  resumePendingNotify: () => Promise<SendResult | null>;
  /** donorId -> true while that donor's request is in flight. */
  notifying: Record<string, boolean>;
  /** Record a new request status for a donor (immediately visible everywhere). */
  setStatus: (donorId: string, status: DonorRequestStatus, requestId?: string | null) => void;
  /** Overlay the shared statuses on a list of donors fetched by a screen. */
  mergeStatuses: <T extends { _id: string; requestStatus?: string | null; requestId?: string | null }>(list: T[]) => T[];
  /** A screen finished a fresh server fetch: drop overrides the server has since caught up with. */
  reconcile: (fetchStartedAt: number, donorIds: string[]) => void;
  /** Direct "Notify" request with the seeker's saved primary address. */
  sendDirectRequest: (donorId: string, bloodType: string) => Promise<SendResult>;
};

const DonorRequestsCtx = createContext<Ctx>({
  pendingNotify: null,
  queuePendingNotify: () => {},
  clearPendingNotify: () => {},
  resumePendingNotify: async () => null,
  notifying: {},
  setStatus: () => {},
  mergeStatuses: (list) => list,
  reconcile: () => {},
  sendDirectRequest: async () => ({ ok: false, requiresAddress: false, message: "" }),
});

export const useDonorRequests = () => useContext(DonorRequestsCtx);

export function DonorRequestsProvider({ children }: { children: React.ReactNode }) {
  const { token, user } = useAuth();
  const pendingStorageKey = user?.userId ? `@blood-donation/pending-notify/${user.userId}` : null;
  const [pendingNotify, setPendingNotify] = useState<PendingNotify | null>(null);
  const pendingNotifyRef = useRef<PendingNotify | null>(null);
  const [overrides, setOverrides] = useState<Record<string, Override>>({});
  const [notifying, setNotifying] = useState<Record<string, boolean>>({});
  const inFlight = useRef<Set<string>>(new Set());
  const socket = useSocket();

  // A different account must never inherit the previous one's request state.
  useEffect(() => {
    // Functional form returns the same object when already empty, so the first
    // run on mount no longer causes a pointless extra render of every consumer.
    setOverrides((prev) => (Object.keys(prev).length === 0 ? prev : {}));
    setNotifying((prev) => (Object.keys(prev).length === 0 ? prev : {}));
    inFlight.current.clear();
  }, [token]);

  // Keep a single pending donor action across the Add Address route. The key is
  // user-scoped so an account switch can never resume another seeker's action.
  useEffect(() => {
    let active = true;
    pendingNotifyRef.current = null;
    setPendingNotify(null);
    if (!pendingStorageKey) return () => { active = false; };
    AsyncStorage.getItem(pendingStorageKey).then((raw) => {
      if (!active || !raw) return;
      try {
        const parsed = JSON.parse(raw) as PendingNotify;
        if (parsed?.donorId && parsed?.bloodType) {
          pendingNotifyRef.current = parsed;
          setPendingNotify(parsed);
        }
      } catch {
        void AsyncStorage.removeItem(pendingStorageKey);
      }
    }).catch(() => {});
    return () => { active = false; };
  }, [pendingStorageKey]);

  const queuePendingNotify = useCallback((donorId: string, bloodType: string) => {
    const pending = { donorId, bloodType, createdAt: Date.now() };
    pendingNotifyRef.current = pending;
    setPendingNotify(pending);
    if (pendingStorageKey) void AsyncStorage.setItem(pendingStorageKey, JSON.stringify(pending));
  }, [pendingStorageKey]);

  const clearPendingNotify = useCallback(() => {
    pendingNotifyRef.current = null;
    setPendingNotify(null);
    if (pendingStorageKey) void AsyncStorage.removeItem(pendingStorageKey);
  }, [pendingStorageKey]);

  const setStatus = useCallback((donorId: string, status: DonorRequestStatus, requestId?: string | null) => {
    // A legacy cancelled request is not a request state: it is the normal "Notify" state.
    if (status === "cancelled_by_seeker") {
      setOverrides((prev) => ({ ...prev, [donorId]: { status: null, requestId: null, at: Date.now() } }));
      return;
    }
    setOverrides((prev) => ({
      ...prev,
      [donorId]: { status, requestId: requestId ?? prev[donorId]?.requestId ?? null, at: Date.now() },
    }));
  }, []);

  // Realtime: every lifecycle transition (accepted, locked, on hold, expired at the 12 h
  // deadline, released, completed, ...) arrives as "blood_request_status_updated" from the
  // backend. Writing it here once updates Home, Guided Search and Donor Profile together,
  // so a card flips to Notify / Re-notify the moment the server expires or releases it.
  const myUserId = user?.userId ? String(user.userId) : "";
  useEffect(() => {
    if (!socket) return;
    const handler = (p: { donorId?: string; requestId?: string; requestStatus?: string; seekerId?: string }) => {
      if (!p?.donorId || !p?.requestStatus) return;
      // Only requests I sent as a seeker affect my donor cards.
      if (myUserId && p.seekerId && String(p.seekerId) !== myUserId) return;
      setStatus(String(p.donorId), p.requestStatus as DonorRequestStatus, p.requestId ?? null);
    };
    socket.on("blood_request_status_updated", handler);
    return () => {
      socket.off("blood_request_status_updated", handler);
    };
  }, [socket, myUserId, setStatus]);

  const mergeStatuses = useCallback(
    <T extends { _id: string; requestStatus?: string | null; requestId?: string | null }>(list: T[]): T[] => {
      return list.map((item) => {
        const o = overrides[item._id];
        if (o) {
          return {
            ...item,
            requestStatus: o.status,
            requestId: o.status === null ? null : o.requestId ?? item.requestId ?? null,
          };
        }
        // Defensive: a legacy cancelled request is simply "Notify" again.
        if (item.requestStatus === "cancelled_by_seeker") return { ...item, requestStatus: null, requestId: null };
        return item;
      });
    },
    [overrides]
  );

  const reconcile = useCallback((fetchStartedAt: number, donorIds: string[]) => {
    setOverrides((prev) => {
      let changed = false;
      const next = { ...prev };
      donorIds.forEach((id) => {
        if (next[id] && next[id].at < fetchStartedAt) {
          delete next[id];
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, []);

  const sendDirectRequest = useCallback(
    async (donorId: string, bloodType: string): Promise<SendResult> => {
      if (inFlight.current.has(donorId)) return { ok: false, requiresAddress: false, message: "" };
      inFlight.current.add(donorId);
      setNotifying((prev) => ({ ...prev, [donorId]: true }));
      try {
        const res = await seekerApi.sendRequest(donorId, {
          requestedBloodType: bloodType,
          seekerName: "You",
          seekerPhone: "",
          seekerLocation: { province: "", city: "", addressLine: "" },
        });
        const requestId: string | null = res?.data?.request?._id ?? null;
        setStatus(donorId, "pending", requestId);
        if (pendingNotifyRef.current?.donorId === donorId) clearPendingNotify();
        return { ok: true, requestId };
      } catch (err: any) {
        const requiresAddress = !!err?.response?.data?.requiresAddress;
        const status = Number(err?.response?.status) || 0;
        // Keep a queued action for transient transport/server failures. A retry
        // is safe: the backend checks for an existing open request before it
        // creates another one. Deterministic client/business-rule failures can
        // clear the pending action after the caller explains the failure.
        const retryable = !status || status >= 500 || status === 408 || status === 429;
        if (requiresAddress) queuePendingNotify(donorId, bloodType);
        return {
          ok: false,
          requiresAddress,
          retryable,
          message: apiError(err).message,
        };
      } finally {
        inFlight.current.delete(donorId);
        setNotifying((prev) => {
          const next = { ...prev };
          delete next[donorId];
          return next;
        });
      }
    },
    [setStatus, queuePendingNotify, clearPendingNotify]
  );

  const resumePendingNotify = useCallback(async (): Promise<SendResult | null> => {
    const pending = pendingNotifyRef.current;
    if (!pending) return null;
    const result = await sendDirectRequest(pending.donorId, pending.bloodType);
    if (!result.ok && !result.requiresAddress && !result.retryable) {
      clearPendingNotify();
    }
    return result;
  }, [sendDirectRequest, clearPendingNotify]);

  const value = useMemo(
    () => ({
      pendingNotify,
      queuePendingNotify,
      clearPendingNotify,
      resumePendingNotify,
      notifying,
      setStatus,
      mergeStatuses,
      reconcile,
      sendDirectRequest,
    }),
    [pendingNotify, queuePendingNotify, clearPendingNotify, resumePendingNotify, notifying, setStatus, mergeStatuses, reconcile, sendDirectRequest]
  );

  return <DonorRequestsCtx.Provider value={value}>{children}</DonorRequestsCtx.Provider>;
}
