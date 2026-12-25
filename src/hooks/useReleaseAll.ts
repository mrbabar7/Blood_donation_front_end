// "Release All": frees every request held behind the donor's commitment, after a
// confirmation. Used by the Home sheet and by the Needs Attention card.
import { useRef, useState } from "react";
import { useAlert } from "../context/AlertContext";
import { useLanguage } from "../context/LanguageContext";
import { apiError } from "../api/client";
import { newIdempotencyKey, requestsV2Api } from "../api/requests";

export function useReleaseAll(onDone: () => void) {
  const { t } = useLanguage();
  const alert = useAlert();
  const [busy, setBusy] = useState(false);
  // One key per intent: a retry after a lost connection reuses it
  const key = useRef<string | null>(null);
  const release = async () => {
    if (!key.current) key.current = newIdempotencyKey();
    setBusy(true);
    try {
      await requestsV2Api.releaseAll(key.current);
      key.current = null;
    } catch (err: any) {
      if (err?.response?.status) key.current = null;
      alert(t("errorTitle"), apiError(err).message);
    } finally {
      setBusy(false);
      onDone();
    }
  };
  const ask = () =>
    alert(t("lc2ReleaseAll"), t("lc2ReleaseAllBody"), [
      { text: t("cancel"), style: "cancel" },
      { text: t("lc2ReleaseAll"), style: "destructive", onPress: release },
    ]);
  return { ask, busy };
}
