import React, { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useAppTheme } from "../theme/ThemeContext";

import { useLanguage } from "../context/LanguageContext";
import { useDesign } from "../theme/redesign";
import {
  textStyle,
  textScale,
  inputScale,
  sansWeight,
} from "../theme/typography";
import AppText from "./AppText";
import BottomSheet, { SheetTitle } from "./BottomSheet";
import Icon from "./Icon";

const SEARCH_THRESHOLD = 8;
const asIs = (option: string) => option;

export default function Dropdown({
  label,
  value,
  options,
  onSelect,
  placeholder,
  disabled,
  compact,
  searchable,
  optionLabel = asIs,
  error = false,
}: {
  label: string;
  value: string | null;
  options: string[];
  onSelect: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;

  compact?: boolean;

  searchable?: boolean;
  /** What an option is called on screen (its Urdu name); the value stays the option itself. */
  optionLabel?: (option: string) => string;
  /** Red outline: the choice is missing or no longer valid. */
  error?: boolean;
}) {
  const { theme } = useAppTheme();
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const resolvedPlaceholder = placeholder ?? t("selectPlaceholder");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const showSearch = !!searchable || options.length > SEARCH_THRESHOLD;

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.toLowerCase().includes(q) || optionLabel(o).toLowerCase().includes(q));
  }, [options, query, optionLabel]);

  const closeSheet = () => {
    setOpen(false);
    setQuery("");
  };

  return (
    <View style={{ marginBottom: compact ? 0 : 16 }}>
      {compact ? (
        <Pressable
          onPress={() => !disabled && options.length > 0 && setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={value ? `${label}, ${optionLabel(value)}` : label}
          accessibilityState={{ disabled: !!disabled || options.length === 0 }}
          style={[
            styles.compactField,
            {
              borderColor: error ? d.red : d.field,
              borderWidth: error ? 2 : 1,
              backgroundColor: d.surface,
              opacity: disabled || options.length === 0 ? 0.55 : 1,
              flexDirection: isRTL ? "row-reverse" : "row",
            },
          ]}
        >
          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              ...textStyle("bodyLarge", "regular"),
              color: value ? d.ink : d.muted,
              textAlign: isRTL ? "right" : "left",
            }}
          >
            {(value ? optionLabel(value) : null) ??
              (options.length === 0
                ? t("selectProvinceFirst")
                : resolvedPlaceholder)}
          </Text>
          <Icon symbol="expandMore" size="medium" tone="secondary" />
        </Pressable>
      ) : (
        <Pressable
          onPress={() => !disabled && options.length > 0 && setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={value ? `${label}, ${optionLabel(value)}` : label}
          accessibilityState={{ disabled: !!disabled || options.length === 0 }}
          style={[styles.compactField, { borderColor: error ? d.red : d.field, borderWidth: error ? 2 : 1, backgroundColor: disabled ? d.divider : d.surface, flexDirection: isRTL ? "row-reverse" : "row" }]}
        >
          <View style={{ flex: 1 }}>
            {value ? <AppText variant="caption" weight="semibold" numberOfLines={1} style={{ color: d.muted, textAlign: isRTL ? "right" : "left" }}>{label}</AppText> : null}
            <AppText variant="bodyLarge" numberOfLines={1} style={{ color: value ? d.ink : d.muted, textAlign: isRTL ? "right" : "left" }}>{value ? optionLabel(value) : label}</AppText>
          </View>
          <Icon symbol="expandMore" size="medium" tone="secondary" />
        </Pressable>
      )}

      <BottomSheet visible={open} onClose={closeSheet} testID="dropdown" scroll={false} height={showSearch ? "80%" : undefined}>
        <SheetTitle>{label}</SheetTitle>
        {showSearch && (
          <View
            style={[
              styles.searchWrap,
              {
                borderColor: d.field,
                backgroundColor: d.surface,
                flexDirection: isRTL ? "row-reverse" : "row",
              },
            ]}
          >
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t("searchPlaceholderTemplate").replace(
                "{type}",
                label,
              )}
              placeholderTextColor={theme.textSecondary}
              autoCorrect={false}
              autoCapitalize="none"
              style={[
                styles.searchInput,
                {
                  color: theme.textPrimary,
                  textAlign: isRTL ? "right" : "left",
                },
              ]}
            />
            {query.length > 0 && (
              <Pressable onPress={() => setQuery("")} hitSlop={10}>
                <Icon
                  name="close"
                  size="medium"
                  color={theme.textSecondary}
                />
              </Pressable>
            )}
          </View>
        )}

        {filteredOptions.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Text
              style={{
                color: theme.textSecondary,
                textAlign: "center",
                ...textScale("bodyLarge"),
              }}
            >
              {t("noResultsFound")}
            </Text>
          </View>
        ) : (
          <FlatList
            data={filteredOptions}
            keyExtractor={(item) => item}
            // Fills whatever is left under the fixed title + search box.
            style={showSearch ? { flex: 1 } : undefined}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  onSelect(item);
                  closeSheet();
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: item === value }}
                style={[styles.option, { flexDirection: isRTL ? "row-reverse" : "row", borderBottomColor: d.divider }]}
              >
                <Text
                  style={{
                    color:
                      item === value ? d.teal : theme.textPrimary,
                    fontFamily:
                      item === value
                        ? sansWeight("bold")
                        : sansWeight("regular"),
                    ...textScale("bodyLarge"),
                  }}
                >
                  {optionLabel(item)}
                </Text>
                {item === value && (
                  <Icon
                    name="checkmark"
                    size="medium"
                    color={d.teal}
                  />
                )}
              </Pressable>
            )}
          />
        )}
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  compactField: {
    height: 60,
    borderRadius: 16,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  emptyWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 24,
  },
  searchWrap: {
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 52,
    marginBottom: 12,
  },
  searchInput: { flex: 1, ...inputScale("bodyLarge"), height: "100%" },
  option: {
    justifyContent: "space-between",
    alignItems: "center",
    minHeight: 52,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
});
