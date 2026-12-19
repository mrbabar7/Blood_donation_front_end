import { configureStore } from "@reduxjs/toolkit";
import { useDispatch, useSelector, useStore } from "react-redux";
import donorSearch from "./donorSearchSlice";
import notifications from "./notificationsSlice";

// Redux Toolkit store - introduced incrementally. Only high-frequency /
// many-subscriber state lives here:
//   donorSearch    nearby-donor filters, results, cursor pagination
//   notifications  notification list + unread count
// Low-frequency state (theme, language, auth lifecycle, profile) intentionally
// stays in Context; chat message/typing state is screen-local today, so there
// is no cross-app fan-out to remove (see docs/STATE_AND_PERFORMANCE.md).
// Nothing is persisted from here automatically: the only persisted data is the
// donor first-page cache in donorSearchCache.ts.
export const store = configureStore({
  reducer: { donorSearch, notifications },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
export const useAppStore = useStore.withTypes<typeof store>();
