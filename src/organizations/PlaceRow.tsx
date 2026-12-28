// "Lahore, Punjab · Change": where services are searched from, with the sheet to change it.
import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import BottomSheet, { SheetTitle } from "../components/BottomSheet";
import { useOrgText } from "../i18n/organizationTranslations";
import { useRegions } from "../hooks/useRegions";
import { useSearchPlace } from "../hooks/useSearchPlace";
import { areaOf, locateDevice } from "../location/device";
import { choosePlace, findCities, type SearchPlace } from "../location/searchPlace";
import { inputStyle } from "../theme/typography";
import { BankButton, BankText, LineIcon, useBankLook } from "./BankKit";

/** `near` reads "Near Lahore, Punjab", for lists sorted by distance. */
export default function PlaceRow({ near = false }: { near?: boolean }) {
  const { c, row } = useBankLook();
  const { t } = useOrgText();
  const { label } = useSearchPlace();
  const [open, setOpen] = useState(false);
  return (
    <>
      <View style={[styles.row, { flexDirection: row }]}>
        <LineIcon name="pin" size={18} color={c.maroonInk} />
        <BankText size="place" style={{ flex: 1 }} color={label ? c.ink : c.text}>{label ? (near ? t("placeNear", { place: label }) : label) : t("placeNotChosen")}</BankText>
        <Pressable onPress={() => setOpen(true)} hitSlop={14} accessibilityRole="button" accessibilityLabel={t("placeChangeLabel")}>
          <BankText size="link" color={c.maroonInk}>{t(label ? "placeChange" : "placeChoose")}</BankText>
        </Pressable>
      </View>
      {open && <PlaceSheet onClose={() => setOpen(false)} />}
    </>
  );
}

/** Where to search: here, or a city from the list. */
export function PlaceSheet({ onClose }: { onClose: () => void }) {
  const { c, row, align } = useBankLook();
  const { t } = useOrgText();
  const { regions, cityLabel, provinceLabel } = useRegions();
  const [typed, setTyped] = useState("");
  const [locating, setLocating] = useState(false);
  const [problem, setProblem] = useState("");
  const cities = useMemo(() => findCities({ regions, label: cityLabel }, typed), [regions, cityLabel, typed]);

  const choose = (place: SearchPlace) => {
    choosePlace(place);
    onClose();
  };
  const here = async () => {
    setLocating(true);
    setProblem("");
    const r = await locateDevice({ ask: true });
    setLocating(false);
    if (!r.ok) return setProblem(t("placeNoPosition"));
    const at = { latitude: r.fix.latitude, longitude: r.fix.longitude };
    const area = areaOf(at, regions);
    if (!area) return setProblem(t("placeOutside"));
    choose({ province: area.province, city: area.city, at });
  };

  return (
    <BottomSheet visible onClose={onClose} error={problem} testID="place-sheet">
      <SheetTitle>{t("placeTitle")}</SheetTitle>
      <BankButton label={t("placeHere")} onPress={here} loading={locating} />
      <TextInput
        value={typed}
        onChangeText={setTyped}
        placeholder={t("placeSearch")}
        accessibilityLabel={t("placeSearch")}
        placeholderTextColor={c.muted}
        maxLength={60}
        style={[styles.input, { color: c.ink, backgroundColor: c.surface, borderColor: c.line, textAlign: align }]}
      />
      <View>
        {cities.map((x) => (
          <Pressable key={`${x.province}/${x.city}`} onPress={() => choose(x)} accessibilityRole="button" style={({ pressed }) => [styles.city, { flexDirection: row, borderBottomColor: c.line, opacity: pressed ? 0.6 : 1 }]}>
            <BankText size="place" style={{ flex: 1 }}>{cityLabel(x.province, x.city)}</BankText>
            <BankText size="small">{provinceLabel(x.province)}</BankText>
          </Pressable>
        ))}
        {!cities.length && <BankText>{t("placeNone")}</BankText>}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: "center", gap: 8 },
  input: { ...inputStyle("body", "medium"), minHeight: 50, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14 },
  city: { minHeight: 50, alignItems: "center", gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 10 },
});
