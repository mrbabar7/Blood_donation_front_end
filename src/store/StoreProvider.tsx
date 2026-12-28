import React, { useEffect, useRef } from "react";
import { Provider } from "react-redux";
import { store, useAppDispatch } from "./index";
import { cancelDonorSearch, sessionChanged } from "./donorSearchSlice";
import { clearDonorSearchCache } from "./donorSearchCache";
import { clearChatCache } from "./chatCache";
import { endAllLiveShares } from "../chat/liveShare";
import { clearChatNotifications } from "../services/chatPush";
import { resetRequestSharing } from "../api/requestSharing";
import { useAuth } from "../context/AuthContext";

// Ties Redux state to the auth lifecycle (which itself stays in Context):
// when the signed-in user changes or logs out, the previous account's donor
// results are discarded from memory AND from the persisted first-page cache.
function SessionBridge() {
  const { user, booting, unconfirmed } = useAuth();
  const dispatch = useAppDispatch();
  const userId = user?.userId ?? null;
  const previous = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    // Wait for the stored session to load: during boot `user` is briefly null
    // even for a signed-in user, and must not look like a logout (that would
    // wipe the persisted cache on every cold start).
    if (booting) return;
    cancelDonorSearch();
    // Another account must never be served a list that was requested for this one.
    resetRequestSharing();
    dispatch(sessionChanged(userId));
    const left = !!previous.current && previous.current !== userId;
    // The persisted cache is also owner-checked on read. Private message history must not
    // outlive the session that fetched it, also when that session ended while the app was
    // closed. Only a session that may still be good keeps it, unread, until the server answers.
    if (left || (!userId && unconfirmed !== "offline")) {
      void clearDonorSearchCache();
      void clearChatCache();
      void clearChatNotifications();
    }
    if (left) endAllLiveShares();
    previous.current = userId;
  }, [userId, booting, unconfirmed, dispatch]);

  return null;
}

export function ReduxProvider({ children }: { children: React.ReactNode }) {
  return <Provider store={store}>{children}</Provider>;
}

export { SessionBridge };
