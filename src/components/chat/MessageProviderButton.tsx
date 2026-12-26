import React, { useState } from "react";
import { StyleProp, ViewStyle } from "react-native";
import { useRouter } from "expo-router";
import { SmallButton } from "../DesignKit";
import { useAlert } from "../../context/AlertContext";
import { useOrgText, OrgTextKey } from "../../i18n/organizationTranslations";
import { openConversation } from "../../chat/openConversation";
import type { ConversationKind, Side } from "../../api/conversations";

/**
 * "Message" button that opens the conversation about one blood request, trip or hospital
 * request. Staff pass as="org". Shown on cards in the person's own screens and in the
 * staff lists; the server decides who may open it.
 */
export default function MessageProviderButton({
  kind,
  refId,
  as = null,
  labelKey = "convMessage",
  height = 38,
  variant = "outline",
  style,
}: {
  kind: ConversationKind;
  refId: string;
  as?: Side | null;
  labelKey?: string;
  height?: number;
  variant?: "primary" | "outline" | "dark";
  style?: StyleProp<ViewStyle>;
}) {
  const router = useRouter();
  const alert = useAlert();
  const { t: tk } = useOrgText();
  const t = (k: string) => tk(k as OrgTextKey);
  const [busy, setBusy] = useState(false);
  return (
    <SmallButton
      label={t(labelKey)}
      icon="forum"
      height={height}
      variant={variant}
      loading={busy}
      style={style}
      onPress={async () => {
        if (busy) return;
        setBusy(true);
        await openConversation(router, kind, refId, as, (m) => alert(t("convCouldntOpen"), m), t("tryAgain"));
        setBusy(false);
      }}
    />
  );
}
