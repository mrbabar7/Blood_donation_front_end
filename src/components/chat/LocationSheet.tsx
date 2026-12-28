import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import MapView, { Marker } from "react-native-maps";
import AppButton from "../AppButton";
import AppText from "../AppText";
import LifecycleButton from "../LifecycleButton";
import BottomSheet, { SheetTitle } from "../BottomSheet";
import StickyFooter from "../StickyFooter";
import { useDesign } from "../../theme/redesign";
import { useChatText } from "../../i18n/chatTranslations";
import { useLocationProblem } from "../../hooks/useLocationProblem";
import { useRegions } from "../../hooks/useRegions";
import { describePoint, locateDevice } from "../../location/device";
import type { NewLocation } from "../../api/chats";

type Point = { latitude: number; longitude: number; label: string; accuracy: number | null };
const LIVE = [
  { minutes: 15, key: "chatLive15" },
  { minutes: 60, key: "chatLive60" },
  { minutes: 480, key: "chatLive480" },
];

// Shows the person exactly what would be shared before anything is sent: this phone's
// position now (never the address in the profile), or an organization's branch.
export default function LocationSheet({ branch, canLive, onSend, onClose }: { branch: { latitude: number; longitude: number; name: string } | null; canLive: boolean; onSend: (l: NewLocation) => void; onClose: () => void }) {
  const d = useDesign();
  const { t, isRTL } = useChatText();
  const problem = useLocationProblem();
  const { regions } = useRegions(!branch);
  const [point, setPoint] = useState<Point | null>(branch ? { latitude: branch.latitude, longitude: branch.longitude, label: branch.name, accuracy: null } : null);
  const [naming, setNaming] = useState(!branch);
  const align = isRTL ? ("right" as const) : ("left" as const);
  const latest = useRef({ problem, onClose, regions });
  latest.current = { problem, onClose, regions };

  useEffect(() => {
    if (branch) return;
    let live = true;
    (async () => {
      const here = await locateDevice({ precise: true, maxAgeMs: 30_000 });
      if (!live) return;
      if (!here.ok) {
        latest.current.onClose();
        return latest.current.problem(here.problem);
      }
      setPoint({ ...here.fix, label: "" });
      const named = await describePoint(here.fix, latest.current.regions, { needAddress: false, urdu: isRTL }).catch(() => null);
      if (!live) return;
      if (named?.ok) setPoint({ ...here.fix, label: [named.place.addressLine, named.place.city].filter(Boolean).filter((x, i, all) => !all.some((y, j) => j < i && y.includes(x))).join(", ") });
      setNaming(false);
    })();
    return () => {
      live = false;
    };
    // The position is read once, when the sheet opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = (minutes?: number) => {
    if (point) onSend({ latitude: point.latitude, longitude: point.longitude, label: point.label, ...(minutes ? { isLive: true, durationMinutes: minutes } : {}) });
  };

  return (
    <BottomSheet visible onClose={onClose} testID="chat-location">
      <SheetTitle>{t(branch ? "chatShareLocation" : "chatLocationTitle")}</SheetTitle>
      {point ? (
        <>
          <MapView style={{ height: 190, borderRadius: 16, overflow: "hidden" }} scrollEnabled={false} rotateEnabled={false} pitchEnabled={false} toolbarEnabled={false}
            initialRegion={{ latitude: point.latitude, longitude: point.longitude, latitudeDelta: 0.008, longitudeDelta: 0.008 }}>
            <Marker coordinate={{ latitude: point.latitude, longitude: point.longitude }} />
          </MapView>
          <View style={{ gap: 2 }}>
            <AppText testID="chat-location-label" variant="body" weight="semibold" style={{ color: d.ink, textAlign: align }}>{point.label || (naming ? t("chatLocationFinding") : t("chatNoPlaceName"))}</AppText>
            <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>
              {`${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}`}{point.accuracy ? ` · ${t("chatLocationApprox", { m: Math.round(point.accuracy) })}` : ""}
            </AppText>
          </View>
          <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>{t(branch ? "chatLocationBranchNote" : "chatLocationNote")}</AppText>
          {canLive && !branch ? (
            <View style={{ gap: 8, marginTop: 4 }}>
              <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>{t("chatLocationLive")}</AppText>
              <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 8 }}>
                {LIVE.map((o) => (
                  <LifecycleButton key={o.minutes} label={t(o.key)} disabled={naming} onPress={() => send(o.minutes)} style={{ flex: 1 }} />
                ))}
              </View>
            </View>
          ) : null}
          <StickyFooter>
            <AppButton testID="chat-location-send" label={t(branch ? "chatLocationSendBranch" : "chatLocationSend")} disabled={naming} onPress={() => send()} />
          </StickyFooter>
        </>
      ) : (
        <View style={{ height: 190, alignItems: "center", justifyContent: "center", gap: 10 }}>
          <ActivityIndicator color={d.teal} />
          <AppText variant="bodySmall" style={{ color: d.text2 }}>{t("chatLocationFinding")}</AppText>
        </View>
      )}
    </BottomSheet>
  );
}
