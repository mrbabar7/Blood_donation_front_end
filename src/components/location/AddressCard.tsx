// A saved address, in the look of the request cards: a band with the city and province, the
// address itself, who to call, and the actions. With `selected` set it is one choice of a list
// (which address a request uses).
import React from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import AppText from "../AppText";
import Icon from "../Icon";
import LifecycleButton from "../LifecycleButton";
import Skeleton from "../Skeleton";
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
  const area = [names.cityLabel(address.province, address.city), names.provinceLabel(address.province)].filter(Boolean).join(isRTL ? "، " : ", ");
  const off = busy || disabled;
  const placed = address.coords?.latitude != null && address.coords?.longitude != null;
  const origin = address.source === "live" ? t("addrLiveChip") : placed ? t("addrPinChip") : null;

  const body = (
    <>
      <View style={{ flexDirection: row, alignItems: "center", gap: 8, backgroundColor: strong ? d.tealTint : d.segment, paddingHorizontal: 14, paddingVertical: 9, minHeight: 42 }}>
        {choice ? <Icon name={selected ? "radio-button-on" : "radio-button-off"} size={20} color={selected ? d.teal : d.dot} /> : <Icon symbol="locationOn" size={18} color={strong ? d.teal : d.muted} />}
        <AppText variant="label" weight="bold" style={{ color: strong ? d.teal : d.text2, flex: 1, textAlign: align }}>{area}</AppText>
        {busy ? (
          <ActivityIndicator size="small" color={d.teal} />
        ) : address.isPrimary ? (
          <View testID="addr-primary" style={{ flexDirection: row, alignItems: "center", gap: 4, backgroundColor: d.teal, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
            <Icon symbol="check" size={13} color={d.onTeal} />
            <AppText variant="caption" weight="semibold" style={{ color: d.onTeal }}>{t("primaryLabel")}</AppText>
          </View>
        ) : null}
      </View>
      <View style={{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: 14, gap: 8 }}>
        <AppText variant="body" weight="bold" style={{ color: d.ink, textAlign: align }}>{address.addressLine}</AppText>
        <View style={{ flexDirection: row, alignItems: "center", gap: 6 }}>
          <Icon symbol="person" size={15} color={d.muted} />
          <AppText variant="caption" style={{ color: d.text2, flex: 1, textAlign: align }}>{`${address.fullName}${isRTL ? "\u200F · \u200F" : " · "}\u200E${address.phone}\u200E`}</AppText>
        </View>
        {origin ? (
          <View style={{ flexDirection: row, alignItems: "center", gap: 6 }}>
            <Icon name={address.source === "live" ? "navigate-outline" : "pin-outline"} size={14} color={d.teal} />
            <AppText variant="caption" weight="semibold" style={{ color: d.teal, flex: 1, textAlign: align }}>{origin}</AppText>
          </View>
        ) : null}
      </View>
    </>
  );

  return (
    <View
      testID={`addr-${address._id}`}
      style={{ backgroundColor: d.surface, borderRadius: 20, borderWidth: choice && selected ? 2 : 1, borderColor: strong ? d.teal : d.border, overflow: "hidden", opacity: busy ? 0.7 : 1 }}
    >
      {choice ? (
        <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected, selected }} accessibilityLabel={[address.addressLine, area, address.isPrimary ? t("primaryLabel") : ""].filter(Boolean).join(", ")} onPress={onSelect} style={({ pressed }) => ({ opacity: pressed ? 0.88 : 1 })}>
          {body}
        </Pressable>
      ) : (
        body
      )}
      {onEdit || onDelete || (onMakePrimary && !address.isPrimary) ? (
        <View style={{ flexDirection: row, alignItems: "center", gap: 8, borderTopWidth: 1, borderTopColor: d.divider, paddingHorizontal: 14, paddingVertical: 10 }}>
          {onMakePrimary && !address.isPrimary ? <LifecycleButton testID="addr-make-primary" label={t("setAsPrimaryAction")} disabled={off} onPress={onMakePrimary} style={{ flexGrow: 1, flexShrink: 1 }} /> : null}
          {onEdit ? <LifecycleButton testID="addr-edit" label={t("rvEdit")} disabled={off} onPress={onEdit} style={{ flexGrow: 1, flexShrink: 1 }} /> : null}
          {onDelete ? (
            <Pressable
              testID="addr-delete"
              accessibilityRole="button"
              accessibilityLabel={`${t("delete")}, ${address.addressLine}`}
              accessibilityState={{ disabled: off }}
              disabled={off}
              onPress={onDelete}
              style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: d.red + "55", backgroundColor: d.surface, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}
            >
              <Icon name="trash-outline" size={18} color={d.red} />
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
  const side = isRTL ? "flex-end" : "flex-start";
  return (
    <View style={{ backgroundColor: d.surface, borderRadius: 20, borderWidth: 1, borderColor: d.border, overflow: "hidden" }}>
      <View style={{ backgroundColor: d.segment, paddingHorizontal: 14, height: 42, justifyContent: "center", alignItems: side }}>
        <Skeleton width={150} height={13} />
      </View>
      <View style={{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: 14, gap: 10, alignItems: side }}>
        <Skeleton width="80%" height={15} />
        <Skeleton width="55%" height={12} />
      </View>
      {actions ? (
        <View style={{ flexDirection: row, alignItems: "center", gap: 8, borderTopWidth: 1, borderTopColor: d.divider, paddingHorizontal: 14, paddingVertical: 10 }}>
          <Skeleton height={44} radius={22} style={{ flex: 1 }} />
          <Skeleton height={44} radius={22} style={{ flex: 1 }} />
          <Skeleton width={44} height={44} radius={22} />
        </View>
      ) : null}
    </View>
  );
}
