// What a request screen shows when there is nothing to list: an icon, one or two lines
// and, when it can help, one button (empty and "couldn't load" states).
import React from "react";
import { View } from "react-native";
import AppText from "./AppText";
import Icon from "./Icon";
import LifecycleButton from "./LifecycleButton";
import { useDesign } from "../theme/redesign";
import type { MaterialSymbolName } from "../theme/materialSymbolPaths";

export default function LifecycleMessage({ symbol, title, body, action, testID }: {
  symbol: MaterialSymbolName; title: string; body?: string; action?: { label: string; onPress: () => void }; testID?: string;
}) {
  const d = useDesign();
  return (
    <View testID={testID} style={{ alignItems: "center", gap: 10, paddingVertical: 32, paddingHorizontal: 24 }}>
      <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: d.tealTint, alignItems: "center", justifyContent: "center" }}>
        <Icon symbol={symbol} size={26} color={d.teal} />
      </View>
      <AppText variant="body" weight="bold" style={{ color: d.ink, textAlign: "center" }}>{title}</AppText>
      {body ? <AppText variant="bodySmall" style={{ color: d.muted, textAlign: "center" }}>{body}</AppText> : null}
      {action ? <LifecycleButton label={action.label} kind="primary" onPress={action.onPress} style={{ marginTop: 4, paddingHorizontal: 24 }} /> : null}
    </View>
  );
}
