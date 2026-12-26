// Pieces the blood stock pages share.
import React from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useDesign } from "../theme/redesign";
import { inputStyle, textStyle } from "../theme/typography";
import { useOrgText, type OrgTextKey } from "../i18n/organizationTranslations";

/** `t` for keys built from server values, and the directions of the current language. */
export function useStockText() {
  const { t, isRTL } = useOrgText();
  return {
    t: (key: string, vars?: Record<string, string | number>) => t(key as OrgTextKey, vars),
    isRTL,
    align: (isRTL ? "right" : "left") as "left" | "right",
    row: (isRTL ? "row-reverse" : "row") as "row" | "row-reverse",
    start: (isRTL ? "flex-end" : "flex-start") as "flex-start" | "flex-end",
  };
}

export function ErrorText({ text }: { text?: string }) {
  const d = useDesign();
  const { t, align } = useStockText();
  // Errors found here are text keys; those from the server are sentences.
  return text ? <Text style={[styles.hint, { color: d.red, textAlign: align }]}>{text.includes(" ") ? text : t(text)}</Text> : null;
}

export function Chips({ label, options, value, onSelect, error }: {
  label?: string;
  options: { id: string; label: string }[];
  value: string;
  onSelect: (id: string) => void;
  error?: string;
}) {
  const d = useDesign();
  const { align, row } = useStockText();
  return (
    <View>
      {!!label && <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{label}</Text>}
      <View style={[styles.chips, { flexDirection: row }]}>
        {options.map((o) => {
          const on = value === o.id;
          return (
            <Pressable
              key={o.id}
              onPress={() => onSelect(o.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={[styles.chip, { borderColor: on ? d.garnetInk : d.border, backgroundColor: on ? d.garnetTint : d.surface }]}
            >
              <Text style={[styles.chipText, { color: on ? d.garnetInk : d.text2 }]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <ErrorText text={error} />
    </View>
  );
}

/** Several lines of text, for bag numbers. */
export function LinesField({ label, hint, value, onChangeText, error }: { label: string; hint?: string; value: string; onChangeText: (v: string) => void; error?: string }) {
  const d = useDesign();
  const { align } = useStockText();
  return (
    <View>
      <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{label}</Text>
      {!!hint && <Text style={[styles.hint, { color: d.text2, textAlign: align }]}>{hint}</Text>}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        multiline
        autoCapitalize="characters"
        autoCorrect={false}
        accessibilityLabel={label}
        style={[styles.lines, { borderColor: error ? d.red : d.border, backgroundColor: d.surface, color: d.ink, textAlign: align }]}
      />
      <ErrorText text={error} />
    </View>
  );
}

/** One blood group, laid out like the label on a bag: the group on garnet, the bags below. */
export function GroupBag({ group, free, detail, selected, onPress }: { group: string; free: number; detail: string; selected: boolean; onPress: () => void }) {
  const d = useDesign();
  const { t } = useStockText();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${group}, ${t("bagsReadyCount", { n: free })}${detail ? `, ${detail}` : ""}`}
      style={({ pressed }) => [styles.bag, { borderColor: selected ? d.garnetInk : d.border, borderWidth: selected ? 2 : 1, backgroundColor: d.surface, opacity: pressed ? 0.85 : 1 }]}
    >
      <View style={[styles.bagTop, { backgroundColor: free ? d.garnet : d.segment }]}>
        <Text style={[styles.bagGroup, { color: free ? "#FFFFFF" : d.text2 }]}>{group}</Text>
      </View>
      <Text style={[styles.bagCount, { color: free ? d.ink : d.muted }]}>{free}</Text>
      <Text style={[styles.bagDetail, { color: d.text2 }]} numberOfLines={2}>{detail}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  label: { ...textStyle("label", "semibold"), marginBottom: 2 },
  hint: { ...textStyle("bodySmall"), marginTop: 4 },
  chips: { flexWrap: "wrap", gap: 8, marginTop: 8 },
  chip: { minHeight: 44, justifyContent: "center", borderWidth: 1, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 8 },
  chipText: { ...textStyle("label", "semibold") },
  lines: { ...inputStyle("body"), borderWidth: 1, borderRadius: 14, minHeight: 100, padding: 12, marginTop: 8, textAlignVertical: "top" },
  bag: { width: "23%", flexGrow: 1, minHeight: 104, borderRadius: 14, overflow: "hidden", alignItems: "center" },
  bagTop: { alignSelf: "stretch", alignItems: "center", paddingVertical: 6 },
  bagGroup: { ...textStyle("label", "bold") },
  bagCount: { ...textStyle("h3"), marginTop: 6 },
  bagDetail: { ...textStyle("bodySmall"), textAlign: "center", paddingHorizontal: 4, paddingBottom: 6 },
});
