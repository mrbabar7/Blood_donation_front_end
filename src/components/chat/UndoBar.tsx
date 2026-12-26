import React from "react";
import { Pressable, View } from "react-native";
import AppText from "../AppText";
import { useAlert } from "../../context/AlertContext";
import { chatsApi } from "../../api/chats";
import { apiError } from "../../api/client";
import { dropUndo, useUndoOffer } from "../../chat/undo";
import { useChatText } from "../../i18n/chatTranslations";

/** Takes back the last "clear" or "delete conversation". `only`: just for this chat. */
export default function UndoBar({ only, bottom, onUndone }: { only?: string; bottom: number; onUndone: () => void }) {
  const { t, isRTL } = useChatText();
  const alert = useAlert();
  const offer = useUndoOffer();
  if (!offer || (only && offer.key !== only)) return null;
  const undo = async () => {
    dropUndo();
    try {
      await chatsApi.undoClear(offer.key);
      onUndone();
    } catch (err) {
      alert(t("chatFailed"), apiError(err).message);
    }
  };
  return (
    <View accessibilityLiveRegion="polite" style={{ position: "absolute", left: 14, right: 14, bottom, flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", justifyContent: "space-between", borderRadius: 14, backgroundColor: "#1D2B28", paddingLeft: 16, paddingRight: 6, minHeight: 48 }}>
      <AppText variant="bodySmall" style={{ color: "#FFFFFF", flex: 1, textAlign: isRTL ? "right" : "left" }}>{t(offer.kind === "cleared" ? "chatCleared" : "chatRemoved")}</AppText>
      <Pressable testID="chat-undo" onPress={undo} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 14 }}>
        <AppText variant="bodySmall" weight="bold" style={{ color: "#7FE3C9" }}>{t("chatUndo")}</AppText>
      </Pressable>
    </View>
  );
}
