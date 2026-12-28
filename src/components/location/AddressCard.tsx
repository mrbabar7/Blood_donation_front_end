// A saved address: where it is, who to call, and the actions. With `selected` set it is one choice of a list
// (which address a request uses).
import React from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import AppText from "../AppText";
import Icon from "../Icon";
import LifecycleButton from "../LifecycleButton";
import Skeleton from "../Skeleton";
import { addressText } from "../../profile/profileModel";
import { cardDepth } from "../../theme/depth";
import { useDesign } from "../../theme/redesign";
import { useLanguage } from "../../context/LanguageContext";
import type { Address } from "../../api/address";
import type { useRegions } from "../../hooks/useRegions";

type Names = Pick<ReturnType<typeof useRegions>, "provinceLabel" | "cityLabel">;

export default function AddressCard({ address, names, selected, busy = false, disabled = false, onSelect, onMakePrimary, onEdit, onDelete }: {
  address: Address;
  names: Names;
  /** Set where one address is chosen from a list. */
  selected?: boolean;
  /** This address is being changed. */
  busy?: boolean;
  /** Another one is. */
  disabled?: boolean;
  onSelect?: () => void;
  onMakePrimary?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const choice = selected !== undefined;
  const strong = choice ? selected : address.isPrimary;
  const place = addressText({ addressLine: address.addressLine, city: address.city }, names.cityLabel(address.province, address.city), isRTL);
  const province = names.provinceLabel(address.province);
  const off = busy || disabled;

  const body = (
    <View style={{ flexDirection: row, gap: 12 }}>
      {choice ? (
        <Icon name={selected ? "radio-button-on" : "radio-button-off"} size={24} color={selected ? d.teal : d.dot} />
      ) : (
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: d.tealTint, alignItems: "center", justifyContent: "center" }}>
          <Icon symbol="locationOn" size={21} color={d.teal} />
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="h4" style={{ color: d.ink, textAlign: align }}>{place}</AppText>
        <AppText variant="body" style={{ color: d.text2, textAlign: align, marginTop: 3 }}>{province}</AppText>
        <AppText variant="body" style={{ color: d.text2, textAlign: align }}>{address.fullName}</AppText>
        <AppText variant="body" style={{ color: d.text2, textAlign: align }}>{`\u200E${address.phone}\u200E`}</AppText>
      </View>
      {busy ? (
        <ActivityIndicator size="small" color={d.teal} />
      ) : address.isPrimary ? (
        <View testID="addr-primary" style={{ alignSelf: "flex-start", backgroundColor: d.tealTint, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4 }}>
          <AppText variant="bodySmall" weight="semibold" style={{ color: d.teal }}>{t("primaryLabel")}</AppText>
        </View>
      ) : null}
    </View>
  );

  return (
    <View
      testID={`addr-${address._id}`}
      style={[cardDepth(d.dark, 2), { backgroundColor: d.surface, borderRadius: 20, borderWidth: choice && selected ? 2 : 1, borderColor: strong ? d.teal : d.border, opacity: busy ? 0.7 : 1 }]}
    >
      {choice ? (
        <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected, selected }} accessibilityLabel={[place, address.isPrimary ? t("primaryLabel") : ""].filter(Boolean).join(", ")} onPress={onSelect} style={({ pressed }) => ({ padding: 16, opacity: pressed ? 0.88 : 1 })}>
          {body}
        </Pressable>
      ) : (
        <View style={{ padding: 16 }}>{body}</View>
      )}
      {onEdit || onDelete || (onMakePrimary && !address.isPrimary) ? (
        <View style={{ flexDirection: row, alignItems: "center", gap: 10, paddingHorizontal: 16, paddingBottom: 16 }}>
          {onEdit ? <LifecycleButton testID="addr-edit" label={t("rvEdit")} disabled={off} onPress={onEdit} style={{ flexGrow: 1, flexShrink: 1 }} /> : null}
          {onMakePrimary && !address.isPrimary ? <LifecycleButton testID="addr-make-primary" kind="soft" label={t("setAsPrimaryAction")} disabled={off} onPress={onMakePrimary} style={{ flexGrow: 1.5, flexShrink: 1 }} /> : null}
          {onDelete ? (
            <Pressable
              testID="addr-delete"
              accessibilityRole="button"
              accessibilityLabel={`${t("delete")}, ${place}`}
              accessibilityState={{ disabled: off }}
              disabled={off}
              onPress={onDelete}
              style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, backgroundColor: d.redTint, alignItems: "center", justifyContent: "center", opacity: off ? 0.5 : pressed ? 0.7 : 1 })}
            >
              <Icon name="trash-outline" size={19} color={d.red} />
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** Stands in for a card while the list loads, with the same outline and rows. */
export function AddressCardSkeleton({ actions = true }: { actions?: boolean }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const row = isRTL ? "row-reverse" : "row";
  return (
    <View style={{ backgroundColor: d.surface, borderRadius: 20, borderWidth: 1, borderColor: d.border, padding: 16, gap: 14 }}>
      <View style={{ flexDirection: row, gap: 12 }}>
        <Skeleton width={40} height={40} radius={12} />
        <View style={{ flex: 1, gap: 10, alignItems: isRTL ? "flex-end" : "flex-start" }}>
          <Skeleton width="85%" height={16} />
          <Skeleton width="45%" height={13} />
          <Skeleton width="55%" height={13} />
        </View>
      </View>
      {actions ? (
        <View style={{ flexDirection: row, alignItems: "center", gap: 10 }}>
          <Skeleton height={44} radius={22} style={{ flex: 1 }} />
          <Skeleton width={44} height={44} radius={22} />
        </View>
      ) : null}
    </View>
  );
}
