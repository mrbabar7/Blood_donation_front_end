import { useCallback, useEffect, useState } from "react";
import { useFocusEffect } from "expo-router";
import { requestsV2Api } from "../api/requests";
import { useRequestUpdates } from "./useRequestUpdates";
import type { LcSendLimit } from "../utils/sendLimitModel";

/**
 * The server's donor contact limit for this user, for a send to `needed` donors. Read
 * again on focus, after every request change (also one made on another device) and when
 * the next place becomes free. Null until the server answered: then nothing is shown and
 * the server alone decides.
 */
export function useSendLimit(needed: number) {
  const [limit, setLimit] = useState<LcSendLimit | null>(null);
  const load = useCallback(() => {
    requestsV2Api
      .sendLimit(Math.max(1, needed))
      .then((r) => setLimit(r.data.sendLimit))
      .catch(() => {});
  }, [needed]);
  useFocusEffect(load);
  useRequestUpdates(load);

  const nextFreeAt = limit?.nextFreeAt;
  useEffect(() => {
    if (!nextFreeAt) return;
    const timer = setTimeout(load, Math.max(1000, Date.parse(nextFreeAt) - Date.now() + 500));
    return () => clearTimeout(timer);
  }, [nextFreeAt, load]);

  return { limit, setLimit, reload: load };
}
