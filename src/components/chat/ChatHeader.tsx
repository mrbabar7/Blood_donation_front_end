import React from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppText from "../AppText";
import Icon from "../Icon";
import { PresenceAvatar, RoundButton } from "./parts";
import { useDesign } from "../../theme/redesign";
import { useChatText } from "../../i18n/chatTranslations";
import { useShownName } from "../../hooks/useShownName";

// Back, who it is and whether they are here, call, and everything else behind the menu.
export default function ChatHeader({ name, photo, online, subtitle, active, muted, onBack, onCall, onMenu, avatar }: {
  name: string; photo: string; /** In place of the photo: Help Chat has a team, not a person. */ avatar?: React.ReactNode; online: boolean; subtitle: string; /** Typing or online: stands out. */ active: boolean; muted: boolean; onBack: () => void; onCall: (() => void) | null; onMenu: (() => void) | null;
}) {
  const d = useDesign();
  const { t, isRTL } = useChatText();
  const shown = useShownName();
  const insets = useSafeAreaInsets();
  const align = isRTL ? ("right" as const) : ("left" as const);
  return (
    <View style={{ paddingTop: insets.top, backgroundColor: d.surface, borderBottomWidth: 1, borderColor: d.divider }}>
      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", minHeight: 58, paddingHorizontal: 4, gap: 4 }}>
        <RoundButton icon="arrow-back" label={t("chatBack")} onPress={onBack} flip={isRTL} />
        {avatar ?? <PresenceAvatar name={name} photo={photo} online={online} size={40} />}
        <View style={{ flex: 1, paddingHorizontal: 6 }}>
          <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 6 }}>
            <AppText accessibilityRole="header" variant="h4" weight="semibold" numberOfLines={1} style={{ color: d.ink, flexShrink: 1, textAlign: align }}>{shown(name)}</AppText>
            {muted ? <Icon name="notifications-off-outline" size={14} color={d.muted} /> : null}
          </View>
          {subtitle ? <AppText testID="chat-presence" variant="caption" numberOfLines={1} style={{ color: active ? d.teal : d.text2, textAlign: align }}>{subtitle}</AppText> : null}
        </View>
        {onCall ? <RoundButton testID="chat-call" icon="call-outline" label={t("chatCall")} onPress={onCall} color={d.teal} background={avatar ? d.tealTint : undefined} /> : null}
        {onMenu ? <RoundButton testID="chat-menu" icon="ellipsis-vertical" label={t("chatMenu")} onPress={onMenu} /> : null}
      </View>
    </View>
  );
}
