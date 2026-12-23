// import React, { useState } from "react";
// import { View, Text, Modal, Pressable } from "react-native";
// import { reservationApi } from "../api/reservations";
// import { apiError } from "../api/client";
// import { useLanguage } from "../context/LanguageContext";
// import { useAlert } from "../context/AlertContext";
// import { useDesign } from "../theme/redesign";
// import { SmallButton } from "./DesignKit";
// import { textStyle } from "../theme/typography";
// import Icon from "./Icon";

// const GROUPS = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"];

// // "Reserve blood" sheet shown from a blood bank's directory card. Sends
// // POST /reservations; the bank's owner confirms or declines it.
// export default function ReserveBloodModal({
//   bank,
//   onClose,
// }: {
//   bank: { _id: string; name: string } | null;
//   onClose: () => void;
// }) {
//   const d = useDesign();
//   const { t, isRTL } = useLanguage();
//   const alert = useAlert();
//   const [group, setGroup] = useState<string | null>(null);
//   const [units, setUnits] = useState(1);
//   const [sending, setSending] = useState(false);
//   const align = isRTL ? "right" : "left";

//   const close = () => {
//     setGroup(null);
//     setUnits(1);
//     onClose();
//   };

//   const send = async () => {
//     if (!bank || !group) return;
//     setSending(true);
//     try {
//       await reservationApi.create({ bankId: bank._id, bloodGroup: group, units });
//       const name = bank.name;
//       close();
//       alert(t("reserveSentTitle"), t("reserveSentBody").replace("{bank}", name));
//     } catch (err: any) {
//       alert(t("errorTitle"), apiError(err).message);
//     } finally {
//       setSending(false);
//     }
//   };

//   return (
//     <Modal visible={!!bank} transparent animationType="fade" onRequestClose={close}>
//       <Pressable style={{ flex: 1, backgroundColor: d.scrim, justifyContent: "center", padding: 24 }} onPress={close}>
//         <Pressable onPress={() => {}} style={{ backgroundColor: d.surface, borderRadius: 24, padding: 20, borderWidth: 1, borderColor: d.border }}>
//           <Text style={{ ...textStyle("bodyLarge", "semibold"), color: d.ink, textAlign: align }}>
//             {t("reserveBloodTitle").replace("{bank}", bank?.name ?? "")}
//           </Text>
//           <Text style={{ ...textStyle("bodySmall"), color: d.muted, marginTop: 4, textAlign: align }}>{t("reserveBloodHint")}</Text>

//           <View style={{ flexDirection: isRTL ? "row-reverse" : "row", flexWrap: "wrap", marginHorizontal: -4, marginTop: 14 }}>
//             {GROUPS.map((g) => {
//               const on = group === g;
//               return (
//                 <View key={g} style={{ width: "25%", padding: 4 }}>
//                   <Pressable
//                     onPress={() => setGroup(g)}
//                     accessibilityRole="radio"
//                     accessibilityState={{ selected: on }}
//                     style={{
//                       height: 46,
//                       borderRadius: 14,
//                       borderWidth: 1,
//                       borderColor: on ? d.red : d.border,
//                       backgroundColor: on ? d.red : d.surface,
//                       alignItems: "center",
//                       justifyContent: "center",
//                     }}
//                   >
//                     <Text style={{ ...textStyle("body", "semibold"), color: on ? "#FFFFFF" : d.ink }}>{g.replace("-", "−")}</Text>
//                   </Pressable>
//                 </View>
//               );
//             })}
//           </View>

//           <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", justifyContent: "space-between", marginTop: 12 }}>
//             <Text style={{ ...textStyle("label", "semibold"), color: d.ink }}>{t("unitsNeeded").charAt(0) + t("unitsNeeded").slice(1).toLowerCase()}</Text>
//             <View style={{ flexDirection: "row", alignItems: "center" }}>
//               <Pressable onPress={() => setUnits((u) => Math.max(1, u - 1))} accessibilityRole="button" style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: d.segment, alignItems: "center", justifyContent: "center" }}>
//                 <Icon symbol="remove" size="small" tone="secondary" />
//               </Pressable>
//               <Text style={{ width: 44, textAlign: "center", ...textStyle("h3"), color: d.ink }}>{units}</Text>
//               <Pressable onPress={() => setUnits((u) => Math.min(20, u + 1))} accessibilityRole="button" style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: d.segment, alignItems: "center", justifyContent: "center" }}>
//                 <Icon symbol="add" size="small" tone="secondary" />
//               </Pressable>
//             </View>
//           </View>

//           <View style={{ flexDirection: isRTL ? "row-reverse" : "row", marginTop: 16 }}>
//             <SmallButton label={t("cancel")} variant="outline" ink flex height={46} style={{ borderRadius: 14 }} onPress={close} />
//             <View style={{ width: 8 }} />
//             <SmallButton label={t("reserveSend")} variant="primary" flex height={46} style={{ borderRadius: 14 }} disabled={!group || sending} onPress={send} />
//           </View>
//         </Pressable>
//       </Pressable>
//     </Modal>
//   );
// }

import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  Modal,
  Pressable,
  ActivityIndicator,
  StyleSheet,
  TextInput,
} from "react-native";
import { reservationApi } from "../api/reservations";
import { apiError } from "../api/client";
import { useLanguage } from "../context/LanguageContext";
import { useAlert } from "../context/AlertContext";
import { useDesign } from "../theme/redesign";
import { textStyle } from "../theme/typography";
import Icon from "./Icon";

const GROUPS = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"];

export default function ReserveBloodModal({
  bank,
  onClose,
  initialGroup = null,
}: {
  bank: { _id: string; name: string } | null;
  onClose: () => void;
  // The blood group being searched for, picked already.
  initialGroup?: string | null;
}) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const alert = useAlert();

  const [group, setGroup] = useState<string | null>(null);
  const [units, setUnits] = useState(1);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);

  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";

  useEffect(() => {
    setGroup(initialGroup && GROUPS.includes(initialGroup) ? initialGroup : null);
    setUnits(1);
    setNote("");
  }, [bank?._id, initialGroup]);

  const close = () => {
    if (sending) return;

    setGroup(null);
    setUnits(1);
    onClose();
  };

  const selectGroup = (nextGroup: string) => {
    if (sending) return;

    // Tapping the active blood group deselects it.
    setGroup((current) => (current === nextGroup ? null : nextGroup));
  };

  const send = async () => {
    if (!bank || !group || sending) return;

    setSending(true);

    try {
      const bankName = bank.name;

      await reservationApi.create({
        bankId: bank._id,
        bloodGroup: group,
        units,
        ...(note.trim() ? { note: note.trim() } : {}),
      });

      setGroup(null);
      setUnits(1);
      onClose();

      alert(
        t("reserveSentTitle"),
        t("reserveSentBody").replace("{bank}", bankName),
      );
    } catch (err: any) {
      alert(t("errorTitle"), apiError(err).message);
    } finally {
      setSending(false);
    }
  };

  const modalTitle = t("reserveBloodTitle").replace("{bank}", bank?.name ?? "");

  return (
    <Modal
      visible={!!bank}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={close}
    >
      <Pressable
        style={[
          styles.backdrop,
          {
            backgroundColor: d.scrim,
          },
        ]}
        onPress={close}
      >
        <Pressable
          onPress={() => {}}
          style={[
            styles.modal,
            {
              backgroundColor: d.surface,
              borderColor: d.border,
            },
          ]}
        >
          {/* Decorative top accent */}
          <View style={[styles.topAccent, { backgroundColor: d.red }]} />

          {/* Header */}
          <View style={[styles.header, { flexDirection: rowDir }]}>
            <View style={[styles.headerIcon, { backgroundColor: d.redTint }]}>
              <Icon symbol="bloodtype" size="large" color={d.red} />
            </View>

            <View style={styles.headerText}>
              <Text
                style={[
                  styles.title,
                  {
                    color: d.ink,
                    textAlign: align,
                  },
                ]}
              >
                {t("reserveBloodTitle").replace("{bank}", bank?.name ?? "")}
              </Text>

              <Text
                style={[
                  styles.subtitle,
                  {
                    color: d.muted,
                    textAlign: align,
                  },
                ]}
              >
                {t("reserveBloodHint")}
              </Text>
            </View>
          </View>

          {/* Blood group section */}
          <View style={styles.section}>
            <View style={[styles.sectionHeading, { flexDirection: rowDir }]}>
              <Text
                style={[
                  styles.sectionLabel,
                  { color: d.ink, textAlign: align },
                ]}
              >
                {t("bloodGroupLabel2")}
              </Text>

              {group && (
                <View
                  style={[
                    styles.selectionBadge,
                    { backgroundColor: d.redTint },
                  ]}
                >
                  <Text style={[styles.selectionBadgeText, { color: d.red }]}>
                    {group.replace("-", "−")}
                  </Text>
                </View>
              )}
            </View>

            <View style={[styles.groupsGrid, { flexDirection: rowDir }]}>
              {GROUPS.map((g) => {
                const active = group === g;

                return (
                  <View key={g} style={styles.groupCell}>
                    <Pressable
                      onPress={() => selectGroup(g)}
                      disabled={sending}
                      accessibilityRole="radio"
                      accessibilityState={{
                        selected: active,
                        disabled: sending,
                      }}
                      style={({ pressed }) => [
                        styles.groupButton,
                        {
                          backgroundColor: active ? d.red : d.canvasAlt,
                          borderColor: active ? d.red : d.border,
                          opacity: pressed ? 0.8 : 1,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.groupText,
                          {
                            color: active ? "#FFFFFF" : d.ink,
                          },
                        ]}
                      >
                        {g.replace("-", "−")}
                      </Text>

                      {active && (
                        <View style={styles.groupCheck}>
                          <Icon symbol="check" size="small" color={d.red} />
                        </View>
                      )}
                    </Pressable>
                  </View>
                );
              })}
            </View>

            <Text
              style={[styles.helperText, { color: d.muted, textAlign: align }]}
            >
              {t("reserveBloodHint")}
            </Text>
          </View>

          {/* Units selector */}
          <View
            style={[
              styles.unitsPanel,
              {
                flexDirection: rowDir,
                backgroundColor: d.canvasAlt,
                borderColor: d.borderSoft,
              },
            ]}
          >
            <View style={styles.unitsText}>
              <Text
                style={[styles.unitsTitle, { color: d.ink, textAlign: align }]}
              >
                {t("unitsNeeded").charAt(0) +
                  t("unitsNeeded").slice(1).toLowerCase()}
              </Text>

              <Text
                style={[
                  styles.unitsSubtitle,
                  { color: d.muted, textAlign: align },
                ]}
              >
                {units} / 20
              </Text>
            </View>

            <View style={styles.counter}>
              <Pressable
                onPress={() => setUnits((current) => Math.max(1, current - 1))}
                disabled={sending || units <= 1}
                accessibilityRole="button"
                accessibilityLabel="Decrease units"
                style={({ pressed }) => [
                  styles.counterButton,
                  {
                    backgroundColor: d.surface,
                    borderColor: d.border,
                    opacity: sending || units <= 1 ? 0.4 : pressed ? 0.65 : 1,
                  },
                ]}
              >
                <Icon symbol="remove" size="small" tone="secondary" />
              </Pressable>

              <Text style={[styles.unitsValue, { color: d.ink }]}>{units}</Text>

              <Pressable
                onPress={() => setUnits((current) => Math.min(20, current + 1))}
                disabled={sending || units >= 20}
                accessibilityRole="button"
                accessibilityLabel="Increase units"
                style={({ pressed }) => [
                  styles.counterButton,
                  {
                    backgroundColor: d.surface,
                    borderColor: d.border,
                    opacity: sending || units >= 20 ? 0.4 : pressed ? 0.65 : 1,
                  },
                ]}
              >
                <Icon symbol="add" size="small" tone="secondary" />
              </Pressable>
            </View>
          </View>

          <TextInput
            value={note}
            onChangeText={setNote}
            editable={!sending}
            maxLength={300}
            placeholder={t("resNote")}
            placeholderTextColor={d.muted}
            accessibilityLabel={t("resNote")}
            style={{
              ...textStyle("body"),
              color: d.ink,
              textAlign: align,
              borderWidth: 1,
              borderColor: d.border,
              borderRadius: 14,
              paddingHorizontal: 14,
              paddingVertical: 10,
              marginTop: 12,
            }}
          />

          {/* Actions */}
          <View style={[styles.actions, { flexDirection: rowDir }]}>
            <Pressable
              onPress={close}
              disabled={sending}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.actionButton,
                styles.cancelButton,
                {
                  backgroundColor: d.surface,
                  borderColor: d.border,
                  opacity: sending ? 0.45 : pressed ? 0.7 : 1,
                },
              ]}
            >
              <Text style={[styles.cancelText, { color: d.ink }]}>
                {t("cancel")}
              </Text>
            </Pressable>

            <Pressable
              onPress={send}
              disabled={!group || sending}
              accessibilityRole="button"
              accessibilityState={{
                disabled: !group || sending,
                busy: sending,
              }}
              style={({ pressed }) => [
                styles.actionButton,
                styles.sendButton,
                {
                  backgroundColor: !group ? d.red + "80" : d.red,
                  opacity: pressed && !sending ? 0.88 : 1,
                  shadowColor: d.red,
                },
              ]}
            >
              {sending ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.sendText}>{t("reserveSend")}</Text>
              )}
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 21,
    paddingVertical: 25,
  },
  modal: {
    width: "100%",
    borderRadius: 30,
    borderWidth: 1,
    padding: 19,
    overflow: "hidden",
    shadowColor: "#172033",
    shadowOpacity: 0.18,
    shadowRadius: 25,
    shadowOffset: { width: 0, height: 12 },
    elevation: 12,
  },
  topAccent: {
    position: "absolute",
    top: 0,
    left: 28,
    right: 28,
    height: 4,
    borderBottomLeftRadius: 5,
    borderBottomRightRadius: 5,
  },

  header: {
    alignItems: "center",
    gap: 13,
    marginTop: 7,
    marginBottom: 23,
  },
  headerIcon: {
    width: 54,
    height: 54,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  headerText: {
    flex: 1,
  },
  title: {
    ...textStyle("bodyLarge", "bold"),
    lineHeight: 23,
  },
  subtitle: {
    ...textStyle("caption"),
    lineHeight: 18,
    marginTop: 5,
  },

  section: {
    marginBottom: 17,
  },
  sectionHeading: {
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 11,
  },
  sectionLabel: {
    ...textStyle("body", "bold"),
  },
  selectionBadge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 30,
  },
  selectionBadgeText: {
    ...textStyle("caption", "bold"),
  },
  groupsGrid: {
    flexWrap: "wrap",
    marginHorizontal: -4,
  },
  groupCell: {
    width: "25%",
    padding: 4,
  },
  groupButton: {
    minHeight: 52,
    borderRadius: 17,
    borderWidth: 1.3,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  groupText: {
    ...textStyle("body", "bold"),
  },
  groupCheck: {
    position: "absolute",
    top: 3,
    right: 3,
    width: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  helperText: {
    ...textStyle("caption"),
    lineHeight: 17,
    marginTop: 9,
  },

  unitsPanel: {
    minHeight: 76,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 13,
    paddingVertical: 11,
    marginBottom: 20,
  },
  unitsText: {
    flex: 1,
  },
  unitsTitle: {
    ...textStyle("body", "bold"),
  },
  unitsSubtitle: {
    ...textStyle("caption"),
    marginTop: 3,
  },
  counter: {
    flexDirection: "row",
    alignItems: "center",
  },
  counterButton: {
    width: 39,
    height: 39,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  unitsValue: {
    width: 42,
    textAlign: "center",
    ...textStyle("h3", "bold"),
  },

  actions: {
    gap: 10,
  },
  actionButton: {
    flex: 1,
    minHeight: 53,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 10,
  },
  cancelButton: {
    borderWidth: 1.2,
  },
  cancelText: {
    ...textStyle("button", "semibold"),
  },
  sendButton: {
    shadowOpacity: 0.2,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  sendText: {
    color: "#FFFFFF",
    ...textStyle("button", "bold"),
  },
});
