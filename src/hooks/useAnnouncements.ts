import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, AppStateStatus, Linking } from "react-native";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRole } from "../context/RoleContext";
import { useAuth } from "../context/AuthContext";
import { announcementsApi, Announcement } from "../api/announcements";
import { getPopupSessionId } from "../services/popupSession";
import { usePopupTurn } from "./usePopupTurn";

// What we remember about a popup the user closed. Everything is saved on the device, so it survives
// the app being killed and reopened.
//  - version:   the popup's version when it was closed. Staff editing / re-publishing the popup changes
//               the version, which makes it show again.
//  - sessionId: the login session it was closed in. A new session (sign-in after sign-out or expiry)
//               shows it again.
//  - permanent: the user ticked "Don't show this again" — it stays hidden until the popup is edited,
//               even across sessions.
type DismissedRecord = {
  version: number;
  sessionId: string;
  dismissedAt: number;
  permanent: boolean;
};
type DismissedMap = Record<string, DismissedRecord>;

const DISMISSED_KEY = "blood_donation_dismissed_announcements_v2";
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
/** Guidance waits this long for the answer; a slower popup is shown after it. */
const CHECK_LIMIT_MS = 4000;
const PRUNE_AFTER_MS = 30 * ONE_DAY_MS;

async function readDismissedMap(): Promise<DismissedMap> {
  try {
    const raw = await AsyncStorage.getItem(DISMISSED_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

async function writeDismissedMap(map: DismissedMap) {
  try {
    await AsyncStorage.setItem(DISMISSED_KEY, JSON.stringify(map));
  } catch {
    // Non-fatal — worst case this popup shows once more.
  }
}

// Pure rule: should this popup be shown now?
export function isEligible(
  a: Announcement,
  rec: DismissedRecord | undefined,
  sessionId: string,
  now = Date.now(),
): boolean {
  // Popups that can't be dismissed are always shown.
  if (a.dismissible === false) return true;
  if (!rec) return true;
  // Staff changed the popup since it was dismissed -> show it again.
  if ((a.version ?? 0) !== rec.version) return true;
  // The user asked not to see this version again.
  if (rec.permanent) return false;
  if (a.displayFrequency === "always") return true;
  if (a.displayFrequency === "once_per_day")
    return now - rec.dismissedAt >= ONE_DAY_MS;
  // once_per_session (default): hidden for the rest of this login session, across app restarts.
  return rec.sessionId !== sessionId;
}

/**
 * Fetches the currently active popups on open and when the app returns to the foreground, filters them
 * with isEligible(), and exposes a one-at-a-time queue plus the actions the popup UI needs.
 */
export function useAnnouncements() {
  const { role } = useRole();
  const { token } = useAuth();
  const router = useRouter();
  const signedIn = !!token;

  const [queue, setQueue] = useState<Announcement[]>([]);
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(false);
  // On open and at each sign-in or mode change: is there a popup to show first?
  const [checking, setChecking] = useState(true);
  const fetchingRef = useRef(false);
  const visibleRef = useRef(false);
  visibleRef.current = visible;
  const sessionRef = useRef("");

  const fetchAndFilter = useCallback(async () => {
    if (fetchingRef.current || visibleRef.current) return; // never swap the queue under someone who is reading it
    fetchingRef.current = true;
    try {
      const [res, dismissed, sessionId] = await Promise.all([
        announcementsApi.getActive(role),
        readDismissedMap(),
        getPopupSessionId(signedIn),
      ]);
      sessionRef.current = sessionId;
      const all = res.data.announcements ?? [];

      // Housekeeping: forget records for popups that no longer exist and are old.
      const liveIds = new Set(all.map((a) => a._id));
      let pruned = false;
      for (const id of Object.keys(dismissed)) {
        if (
          !liveIds.has(id) &&
          Date.now() - (dismissed[id]?.dismissedAt ?? 0) > PRUNE_AFTER_MS
        ) {
          delete dismissed[id];
          pruned = true;
        }
      }
      if (pruned) await writeDismissedMap(dismissed);

      const eligible = all.filter((a) =>
        isEligible(a, dismissed[a._id], sessionId),
      );
      if (eligible.length > 0) {
        setQueue(eligible);
        setIndex(0);
        setVisible(true);
      }
    } catch {
      // Announcements are a nice-to-have — fail silently, closed.
    } finally {
      fetchingRef.current = false;
    }
  }, [role, signedIn]);

  // Check on open, and again when the role or login state changes (a new sign-in is a new session).
  useEffect(() => {
    let live = true;
    const done = () => live && setChecking(false);
    setChecking(true);
    const limit = setTimeout(done, CHECK_LIMIT_MS);
    fetchAndFilter().finally(done);
    return () => {
      live = false;
      clearTimeout(limit);
    };
  }, [fetchAndFilter]);

  // One overlay at a time: the Admin popup goes first, guidance waits until it is closed
  const turn = usePopupTurn("announcement", visible ? "wants" : checking ? "checking" : "none");

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state: AppStateStatus) => {
      if (state === "active") fetchAndFilter();
    });
    return () => sub.remove();
  }, [fetchAndFilter]);

  const current = queue[index];

  // Remember that this popup (this version) was closed in this session. Saved BEFORE the popup hides, so
  // killing the app right after closing it can't bring it back.
  const remember = useCallback(
    async (a: Announcement, permanent: boolean) => {
      const map = await readDismissedMap();
      map[a._id] = {
        version: a.version ?? 0,
        sessionId: sessionRef.current || (await getPopupSessionId(signedIn)),
        dismissedAt: Date.now(),
        permanent,
      };
      await writeDismissedMap(map);
    },
    [signedIn],
  );

  /** Closes the current popup and moves to the next one. `dontShowAgain` = the user ticked the box. */
  const dismissCurrent = useCallback(
    async (dontShowAgain = false) => {
      if (!current) {
        setVisible(false);
        return;
      }
      if (current.dismissible !== false) await remember(current, dontShowAgain);
      setIndex((i) => {
        const next = i + 1;
        if (next < queue.length) return next;
        setVisible(false);
        return i;
      });
    },
    [current, remember, queue.length],
  );

  /** Runs the button (navigate in-app or open the link), then closes the popup. */
  const runAction = useCallback(
    async (dontShowAgain = false) => {
      if (!current || current.actionType === "none" || !current.actionTarget) {
        return dismissCurrent(dontShowAgain);
      }
      if (current.actionType === "navigate") {
        await dismissCurrent(dontShowAgain);
        router.push(current.actionTarget as any);
        return;
      }
      Linking.openURL(current.actionTarget).catch(() => {});
      await dismissCurrent(dontShowAgain);
    },
    [current, dismissCurrent, router],
  );

  return { visible: visible && turn, queue, index, current, dismissCurrent, runAction };
}
