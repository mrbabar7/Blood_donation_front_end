import React, { useCallback, useEffect, useRef, useState } from "react";
import { Linking } from "react-native";
import AppModal from "./AppModal";
import { useLanguage } from "../context/LanguageContext";
import { setUpdateRequiredHandler } from "../api/client";
import { safeUpdateUrl, type UpdateRequiredInfo } from "../api/appVersion";

// Owner decision D-5: when the server refuses a request action because this
// build is older than the minimum supported version (HTTP 426 UPDATE_REQUIRED),
// show one clear "Update required" prompt with a link to the store for this
// platform (Play Store on Android, App Store on iOS). Reads are not affected,
// so the user can still see their requests while they update.
export default function UpdateRequiredHost() {
  const { t } = useLanguage();
  const [info, setInfo] = useState<UpdateRequiredInfo | null>(null);
  const openRef = useRef(false);

  const handle = useCallback((next: UpdateRequiredInfo) => {
    // A burst of refused calls shows the prompt once.
    if (openRef.current) return;
    openRef.current = true;
    setInfo(next);
  }, []);

  useEffect(() => {
    setUpdateRequiredHandler(handle);
    return () => setUpdateRequiredHandler(null);
  }, [handle]);

  const close = () => {
    openRef.current = false;
    setInfo(null);
  };

  const url = safeUpdateUrl(info?.updateUrl);
  const buttons = url
    ? [
        { label: t("updateRequiredLater"), variant: "outline" as const, onPress: close },
        {
          label: t("updateRequiredButton"),
          variant: "primary" as const,
          onPress: () => {
            Linking.openURL(url).catch(() => {});
            close();
          },
        },
      ]
    : [{ label: t("okLabel"), variant: "primary" as const, onPress: close }];

  return (
    <AppModal
      visible={!!info}
      onClose={close}
      tone="warning"
      icon="cloud-download"
      title={t("updateRequiredTitle")}
      message={
        info?.minVersion
          ? t("updateRequiredMessageVersion").replace("{version}", info.minVersion)
          : t("updateRequiredMessage")
      }
      buttons={buttons}
    />
  );
}
