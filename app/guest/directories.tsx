import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  TextInput,
  ActivityIndicator,
} from "react-native";
import { useRouter } from "expo-router";
import * as Location from "expo-location";
import GuestLayout from "../../src/components/GuestLayout";
import { Card, DetailHeader } from "../../src/components/DesignKit";
import { MaterialSymbolName } from "../../src/theme/materialSymbolPaths";
import { OrgType } from "../../src/api/directory";
import { useDirectoryCounts, useDirectorySearch } from "../../src/hooks/useDirectoryOverview";
import { useLanguage } from "../../src/context/LanguageContext";
import { useDesign } from "../../src/theme/redesign";
import { textStyle, inputStyle } from "../../src/theme/typography";
import GradientTile from "../../src/components/GradientTile";
import Icon from "../../src/components/Icon";

const types: OrgType[] = ["bloodbanks", "hospitals", "ambulances", "ngos"];

function GuestDirectoriesScreen() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const router = useRouter();
  const rowDir = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";

  const [city, setCity] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  // Non-blocking: the category cards and actions render right away; counts and search
  // results fill in when (and if) their requests return.
  const counts = useDirectoryCounts();

  // Name the city the phone is actually in, only if location permission was
  // already granted — this screen never prompts for it by itself.
  useEffect(() => {
    (async () => {
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        if (!perm.granted) return;
        const pos = await Location.getLastKnownPositionAsync();
        if (!pos) return;
        const [place] = await Location.reverseGeocodeAsync(pos.coords);
        const name = place?.city || place?.subregion || place?.region;
        if (name) setCity(name);
      } catch {
        // keep the generic subtitle
      }
    })();
  }, []);

  const orgLabel = (type: OrgType): string =>
    ({
      bloodbanks: t("orgTypeBloodbanks"),
      hospitals: t("orgTypeHospitals"),
      ambulances: t("orgTypeAmbulances"),
      ngos: t("orgTypeNgos"),
    })[type];

  const sub = (type: OrgType): string => {
    if (!counts) return "\u00A0"; // keeps the line height until the count arrives
    const n = String(counts[type] ?? 0);
    switch (type) {
      case "bloodbanks":
        return t("dirListedBank").replace("{n}", n);
      case "hospitals":
        return t("dirListedHospital").replace("{n}", n);
      case "ambulances":
        return t("dirListedAmb").replace("{n}", n);
      default:
        return t("dirListedNgo").replace("{n}", n);
    }
  };

  const kindOf: Record<OrgType, "red" | "teal" | "amber" | "indigo"> = { bloodbanks: "red", hospitals: "teal", ambulances: "amber", ngos: "indigo" };
  const tile: Record<
    OrgType,
    { icon: React.ReactNode; bg: string; border: string }
  > = {
    bloodbanks: {
      icon: <Icon symbol="bloodtype" size={28} color="#FFFFFF" />,
      bg: d.redTint,
      border: d.dark ? d.red + "55" : "#F6DAD7",
    },
    hospitals: {
      icon: <Icon name="medkit-outline" size="large" color="#FFFFFF" />,
      bg: d.dark ? d.canvasAlt : "#EAF4F3",
      border: d.dark ? d.border : "#D3E8E6",
    },
    ambulances: {
      icon: <Icon name="location-outline" size="large" color="#FFFFFF" />,
      bg: d.amberTint,
      border: d.dark ? d.warnBorder : "#F1E3C4",
    },
    ngos: {
      icon: <Icon symbol="groups" size={28} color="#FFFFFF" />,
      bg: d.dark ? d.canvasAlt : "#ECEEF6",
      border: d.dark ? d.border : "#D8DDEE",
    },
  };

  const q = query.trim().toLowerCase();
  const { results, searching } = useDirectorySearch(query);

  const chevron = (
    <View style={isRTL ? { transform: [{ scaleX: -1 }] } : undefined}>
      <Icon symbol="chevronRight" size="medium" tone="secondary" />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader
        title={t("directoriesLabel")}
        subtitle={
          city ? t("dirSubtitleNear").replace("{city}", city) : t("dirSubtitle")
        }
        onBack={() =>
          router.canGoBack() ? router.back() : router.replace("/guest-home")
        }
      />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.search,
            {
              flexDirection: rowDir,
              backgroundColor: d.surface,
              borderColor: d.border,
            },
          ]}
        >
          <Icon symbol="search" size="medium" tone="secondary" />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t("dirSearchAll")}
            placeholderTextColor={d.muted}
            style={[
              styles.searchInput,
              { color: d.ink, textAlign: align },
              isRTL ? { marginRight: 12 } : { marginLeft: 12 },
            ]}
          />
          {!!query && (
            <Pressable
              onPress={() => setQuery("")}
              hitSlop={8}
              accessibilityRole="button"
            >
              <Icon name="close-circle" size="medium" tone="secondary" />
            </Pressable>
          )}
        </View>

        {q ? (
          <Card style={{ overflow: "hidden" }}>
            {searching && results.length === 0 ? (
              <View style={{ padding: 16 }}>
                <ActivityIndicator color={d.teal} />
              </View>
            ) : results.length === 0 ? (
              <Text
                style={{
                  ...textStyle("body"),
                  color: d.text2,
                  padding: 16,
                  textAlign: align,
                }}
              >
                {t("dirNoResults")}
              </Text>
            ) : (
              results.map((r, i) => (
                <Pressable
                  key={r.type + r._id}
                  onPress={() =>
                    router.push({
                      pathname: "/guest/directory/[type]" as any,
                      params: { type: r.type, q: query.trim() },
                    })
                  }
                  accessibilityRole="button"
                  style={[
                    styles.resultRow,
                    { flexDirection: rowDir },
                    i > 0 && { borderTopWidth: 1, borderTopColor: d.divider },
                  ]}
                >
                  <GradientTile kind={kindOf[r.type]} size={38}>
                    {r.type === "bloodbanks" ? (
                      <Icon symbol="bloodtype" size="medium" color="#FFFFFF" />
                    ) : r.type === "hospitals" ? (
                      <Icon name="medkit-outline" size="small" color="#FFFFFF" />
                    ) : r.type === "ambulances" ? (
                      <Icon name="location-outline" size="small" color="#FFFFFF" />
                    ) : (
                      <Icon symbol="groups" size="medium" color="#FFFFFF" />
                    )}
                  </GradientTile>
                  <View
                    style={[
                      { flex: 1 },
                      isRTL ? { marginRight: 12 } : { marginLeft: 12 },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.rowTitle,
                        { color: d.ink, textAlign: align },
                      ]}
                    >
                      {r.name}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.rowSub,
                        { color: d.muted, textAlign: align },
                      ]}
                    >
                      {[orgLabel(r.type), r.address]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                  </View>
                  {chevron}
                </Pressable>
              ))
            )}
          </Card>
        ) : (
          <>
            {types.map((ty) => (
              <Pressable
                key={ty}
                onPress={() =>
                  router.push({
                    pathname: "/guest/directory/[type]" as any,
                    params: { type: ty },
                  })
                }
                accessibilityRole="button"
                style={({ pressed }) => ({
                  opacity: pressed ? 0.9 : 1,
                  marginBottom: 12,
                })}
              >
                <Card style={[styles.typeCard, { flexDirection: rowDir }]}>
                  <GradientTile kind={kindOf[ty]} size={52}>{tile[ty].icon}</GradientTile>
                  <View
                    style={[
                      { flex: 1 },
                      isRTL ? { marginRight: 16 } : { marginLeft: 16 },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.typeTitle,
                        { color: d.ink, textAlign: align },
                      ]}
                    >
                      {orgLabel(ty)}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.typeSub,
                        { color: d.muted, textAlign: align },
                      ]}
                    >
                      {sub(ty)}
                    </Text>
                  </View>
                  {chevron}
                </Card>
              </Pressable>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  search: {
    height: 54,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    alignItems: "center",
    marginBottom: 14,
  },
  searchInput: {
    flex: 1,
    height: "100%",
    ...inputStyle("bodyLarge", "regular"),
    padding: 0,
  },
  typeCard: {
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 16,
  },
  bigTile: {
    width: 62,
    height: 62,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  smallTile: {
    width: 40,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  typeTitle: { ...textStyle("h3") },
  typeSub: { ...textStyle("body"), marginTop: 2 },
  resultRow: {
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  rowTitle: { ...textStyle("button") },
  rowSub: { ...textStyle("label", "regular"), marginTop: 1 },
});

// Guest entry point (Guest Home → "Partner with us"). Lives outside the
// authenticated area: GuestLayout only, no tab bar / drawer / My listings /
// Register organisation.
export default function GuestDirectories() {
  return (
    <GuestLayout>
      <GuestDirectoriesScreen />
    </GuestLayout>
  );
}
