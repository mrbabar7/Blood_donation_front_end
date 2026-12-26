// Where a branch is: the shared location form, plus the map pin a branch must have. The pin is
// set with "Use my current location", or on its own beside an address typed by hand.
import React, { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { SmallButton } from "../components/DesignKit";
import Icon from "../components/Icon";
import LocationFields from "../components/location/LocationFields";
import { useDesign } from "../theme/redesign";
import { textStyle } from "../theme/typography";
import { useOrgText } from "../i18n/organizationTranslations";
import { useLocationForm } from "../hooks/useLocationForm";
import { useLocationProblem } from "../hooks/useLocationProblem";
import { locateDevice } from "../location/device";
import { fitsCity, type LatLng } from "../location/resolve";

export type OrgPlace = { province: string; city: string; fullAddress: string; location: LatLng | null };

const keyOf = (p: { province: string; city: string }, line: string) => JSON.stringify([p.province, p.city, line]);
const round = (at: LatLng): LatLng => ({ latitude: Number(at.latitude.toFixed(6)), longitude: Number(at.longitude.toFixed(6)) });
const same = (a: LatLng | null, b: LatLng | null) => a?.latitude === b?.latitude && a?.longitude === b?.longitude;

/** Sets the pin to where the phone is now. */
export function useBranchPin(onPin: (at: LatLng) => void) {
  const [locating, setLocating] = useState(false);
  const explain = useLocationProblem();
  const pin = async () => {
    if (locating) return;
    setLocating(true);
    const here = await locateDevice({ precise: true, maxAgeMs: 2 * 60_000 });
    setLocating(false);
    if (here.ok) onPin(round(here.fix));
    else explain(here.problem);
  };
  return { pin, locating };
}

export function PinSet() {
  const d = useDesign();
  const { t, isRTL } = useOrgText();
  return (
    <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 6, marginTop: 8 }}>
      <Icon symbol="checkCircle" size={18} color={d.okIcon} />
      <Text style={{ ...textStyle("bodySmall", "semibold"), color: d.okText }}>{t("pinSet")}</Text>
    </View>
  );
}

export default function OrgLocationFields({ value, onChange, errors, provinces }: {
  value: OrgPlace;
  onChange: (next: OrgPlace) => void;
  errors: Record<string, string>;
  provinces: string[];
}) {
  const d = useDesign();
  const { t, isRTL } = useOrgText();
  const align = isRTL ? "right" : "left";
  const initial = () => ({ province: value.province, city: value.city, addressLine: value.fullAddress, coords: value.location, source: null });
  const place = useLocationForm({ only: provinces, initial });
  const { value: now, state, reset, regions } = place;
  const outer = keyOf(value, value.fullAddress);
  const synced = useRef(outer);

  // The branch form follows what is entered here…
  useEffect(() => {
    const next = keyOf(now, now.addressLine);
    // The pin stays with an address whose wording changed, not with another city or a cleared form
    const kept = value.location && state.switched !== "blank" && fitsCity(value.location, now.province, now.city, regions) ? value.location : null;
    const location = now.coords ? round(now.coords) : kept;
    if (next === synced.current && same(location, value.location)) return;
    synced.current = next;
    onChange({ province: now.province, city: now.city, fullAddress: now.addressLine, location });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);
  // …and this follows the form when it is filled in again from the server.
  useEffect(() => {
    if (outer === synced.current) return;
    synced.current = outer;
    reset(initial());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outer]);

  const { pin, locating } = useBranchPin((location) => onChange({ ...value, location }));

  return (
    <View style={{ gap: 14 }}>
      <LocationFields form={place} messages={{ province: errors.province, city: errors.city, addressLine: errors.fullAddress }} maxLength={300} />
      <View>
        <Text style={{ ...textStyle("label", "semibold"), color: d.ink, textAlign: align }}>{t("mapPin")}</Text>
        <Text style={{ ...textStyle("bodySmall"), color: d.text2, textAlign: align, marginTop: 4 }}>{t("pinHint")}</Text>
        {value.location ? <PinSet /> : null}
        <SmallButton label={t(value.location ? "pinMoveHere" : "pinSetHere")} icon="locationOn" onPress={pin} loading={locating} disabled={place.busy} style={{ marginTop: 10, alignSelf: isRTL ? "flex-end" : "flex-start" }} />
        {errors.location ? <Text style={{ ...textStyle("bodySmall"), color: d.red, textAlign: align, marginTop: 4 }}>{errors.location}</Text> : null}
      </View>
    </View>
  );
}
