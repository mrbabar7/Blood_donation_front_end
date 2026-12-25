import React, { useCallback, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
  Pressable,
} from "react-native";
import { useRouter } from "expo-router";
import { useFocusRefresh } from "../hooks/useFocusRefresh";
import Skeleton from "../components/Skeleton";
import RescueEmergency from "../components/RescueEmergency";
import CoachMarks from "../components/CoachMarks";
import { useCoachScroll } from "../hooks/useCoachScroll";
import DirectoryGrid from "../components/DirectoryGrid";
import { MaterialSymbolName } from "../theme/materialSymbolPaths";
import {
  Card as DCard,
  HomeHeader,
  LargeButton,
  SectionLabel,
  SmallButton,
} from "../components/DesignKit";
import { useDesign } from "../theme/redesign";
import { donorApi } from "../api/donor";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { textStyle } from "../theme/typography";
import Icon from "../components/Icon";
import GlowBackground from "../components/GlowBackground";
import { LinearGradient } from "expo-linear-gradient";
import { cardDepth } from "../theme/depth";
import GradientTile from "../components/GradientTile";
import ModeSwitch from "../components/ModeSwitch";
import LifecycleAvailabilitySwitch from "../components/LifecycleAvailabilitySwitch";
import LifecycleDonorHome from "../components/LifecycleDonorHome";
import Svg, {
  Path,
  Defs,
  LinearGradient as SvgGradient,
  Stop,
} from "react-native-svg";

// New design: big red blood drop with the blood group inside (replaces the square tag).
function BloodDrop({ label }: { label: string }) {
  return (
    <View
      style={{
        width: 78,
        height: 102,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Svg
        width={98}
        height={110}
        viewBox="0 0 78 92"
        style={{ position: "absolute" }}
      >
        <Defs>
          <SvgGradient id="drop" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#F75D73" />
            <Stop offset="1" stopColor="#D2405D" />
          </SvgGradient>
        </Defs>
        <Path
          d="M39 4 C39 4 8 38 8 58 a31 31 0 0 0 62 0 C70 38 39 4 39 4 Z"
          fill="url(#drop)"
        />
        <Path
          d="M22 52 C22 42 28 34 33 28"
          stroke="rgba(255,255,255,0.45)"
          strokeWidth={4}
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
      <Text
        style={{
          ...textStyle("h3", "bold", "mono"),
          color: "#FFFFFF",
          marginTop: 20,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

type DonorProfile = {
  fullName: string;
  bloodType: string;
  isAvailable: boolean;
  availabilitySwitch?: boolean | null;
  lastDonationDate: string | null;
  nextAvailableDate: string | null;
  district?: string;
  province?: string;
  livesSaved?: number;
};

// One entry in the 2x2 quick-action grid: icon + label on a single row.
function QuickAction({
  icon,
  label,
  color,
  kind = "teal",
  ionIcon,
  onPress,
}: {
  ionIcon?: React.ComponentProps<typeof Icon>["name"];
  icon: MaterialSymbolName;
  label: string;
  color: string;
  kind?: "teal" | "red" | "amber" | "indigo";
  onPress: () => void;
}) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={styles.actionWrap}
    >
      {({ pressed }) => (
        <DCard
          style={[
            styles.actionTile,
            {
              flexDirection: isRTL ? "row-reverse" : "row",
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <GradientTile kind={kind} size={40}>
            {ionIcon ? (
              <Icon name={ionIcon} size="medium" color="#FFFFFF" />
            ) : (
              <Icon symbol={icon} size="medium" color="#FFFFFF" />
            )}
          </GradientTile>
          <Text
            numberOfLines={1}
            style={[
              styles.actionLabel,
              { color: d.ink },
              isRTL ? { marginRight: 12 } : { marginLeft: 12 },
            ]}
          >
            {label}
          </Text>
        </DCard>
      )}
    </Pressable>
  );
}

// Same shape as the status card (blood tag + name/meta, then the eligibility
// band) so nothing jumps when the real data replaces it. Deliberately says
// nothing about eligibility until the status request has actually resolved.
function ProfileCardSkeleton({ rowDir }: { rowDir: "row" | "row-reverse" }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  return (
    <DCard style={{ overflow: "hidden" }}>
      <View style={[styles.profileTop, { flexDirection: rowDir }]}>
        <Skeleton width={48} height={48} radius={11} />
        <View
          style={[
            { flex: 1 },
            isRTL ? { marginRight: 14 } : { marginLeft: 14 },
          ]}
        >
          <Skeleton width="55%" height={16} style={{ marginBottom: 8 }} />
          <Skeleton width="75%" height={12} />
        </View>
      </View>
      <View
        style={[
          styles.band,
          {
            flexDirection: rowDir,
            backgroundColor: d.surface,
          },
        ]}
      >
        <Skeleton width={28} height={28} radius={14} />
        <View
          style={[
            { flex: 1 },
            isRTL ? { marginRight: 12 } : { marginLeft: 12 },
          ]}
        >
          <Skeleton width="50%" height={14} style={{ marginBottom: 6 }} />
          <Skeleton width="70%" height={11} />
        </View>
      </View>
    </DCard>
  );
}

// "Before you decide" accordion on the not-yet-registered screen (11b).
function Accordion({
  items,
  initialOpen,
}: {
  items: { q: string; a: string }[];
  initialOpen: number;
}) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const [open, setOpen] = useState<number | null>(initialOpen);
  return (
    <DCard style={{ overflow: "hidden" }}>
      {items.map((it, i) => {
        const isOpen = open === i;
        return (
          <View
            key={it.q}
            style={
              i > 0
                ? { borderTopWidth: 1, borderTopColor: d.divider }
                : undefined
            }
          >
            <Pressable
              onPress={() => setOpen(isOpen ? null : i)}
              accessibilityRole="button"
              accessibilityState={{ expanded: isOpen }}
              style={[
                styles.accRow,
                { flexDirection: isRTL ? "row-reverse" : "row" },
              ]}
            >
              <Text
                style={[
                  styles.accQ,
                  { color: d.ink, textAlign: isRTL ? "right" : "left" },
                ]}
              >
                {it.q}
              </Text>
              <Icon
                symbol={isOpen ? "expandLess" : "expandMore"}
                size="medium"
                tone="secondary"
              />
            </Pressable>
            {isOpen && (
              <Text
                style={[
                  styles.accA,
                  { color: d.text2, textAlign: isRTL ? "right" : "left" },
                ]}
              >
                {it.a}
              </Text>
            )}
          </View>
        );
      })}
    </DCard>
  );
}

export default function DonorDashboard() {
  const statusCoachRef = useRef<View>(null);
  const switchCoachRef = useRef<View>(null);
  const tilesCoachRef = useRef<View>(null);
  const servicesCoachRef = useRef<View>(null);
  const coachScroll = useCoachScroll();
  const { t, isRTL, language } = useLanguage();
  const { user } = useAuth();
  const router = useRouter();

  const [registered, setRegistered] = useState<boolean | null>(null);
  // loading -> first status request in flight; error -> it failed and there is
  // nothing resolved to show; ready -> `registered` is a real, resolved answer.
  const [statusState, setStatusState] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [donor, setDonor] = useState<DonorProfile | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (
      { fresh }: { fresh: boolean } = { fresh: false },
    ): Promise<boolean> => {
      try {
        const statusRes = await donorApi.checkStatus({ fresh });
        setRegistered(statusRes.data.registered);
        setDonor(statusRes.data.donor ?? null);
        setStatusState("ready");
        return true;
      } catch (err: any) {
        // A failed request is NOT "not registered". Keep whatever was already
        // resolved (stale data beats a wrong conclusion); only when nothing has
        // resolved yet do we show an explicit error state with a retry.
        setStatusState((cur) => (cur === "ready" ? cur : "error"));
        return false;
      }
    },
    [],
  );

  // Loads never overlap (extra asks become one follow-up), regaining focus only
  // reloads when something could have changed (>10 s, a mutation, or a request
  // event since the last load), and pull-to-refresh / Retry always hit the network.
  const { refresh } = useFocusRefresh(load);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refresh(true);
    } finally {
      setRefreshing(false);
    }
  };

  const retryStatus = () => {
    setStatusState("loading");
    refresh(true);
  };

  const d = useDesign();
  const rowDir = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const dateLocale = language === "ur" ? "ur-PK" : "en-GB";
  const shortDate = (iso: string) =>
    new Date(iso).toLocaleDateString(dateLocale, {
      day: "numeric",
      month: "short",
    });
  if (statusState === "ready" && registered === false) {
    const steps: { label: string; done: boolean }[] = [
      { label: t("dhStepAccount"), done: true },
      { label: t("dhStepBlood"), done: false },
      { label: t("dhStepLocation"), done: false },
    ];
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <HomeHeader showBell={false} compact />
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
        >
          <DCard style={{ padding: 16 }}>
            <View style={{ flexDirection: rowDir, alignItems: "center" }}>
              <Icon symbol="badge" size="medium" color={d.amber} />
              <Text
                style={[
                  styles.incomplete,
                  { color: d.amber },
                  isRTL ? { marginRight: 10 } : { marginLeft: 10 },
                ]}
              >
                {t("dhIncomplete").toUpperCase()}
              </Text>
            </View>
            <Text
              style={[styles.finishTitle, { color: d.ink, textAlign: align }]}
            >
              {t("dhFinishTitle")}
            </Text>
            <Text
              style={[styles.finishBody, { color: d.text2, textAlign: align }]}
            >
              {t("dhFinishBody")}
            </Text>
            <View style={{ marginTop: 14, marginBottom: 16 }}>
              {steps.map((st) => (
                <View
                  key={st.label}
                  style={{
                    flexDirection: rowDir,
                    alignItems: "center",
                    marginTop: 9,
                  }}
                >
                  {st.done ? (
                    <Icon symbol="checkCircle" size="medium" color={d.green} />
                  ) : (
                    <View style={[styles.stepCircle, { borderColor: d.dot }]} />
                  )}
                  <Text
                    style={[
                      styles.stepLabel,
                      { color: st.done ? d.text2 : d.ink },
                      isRTL ? { marginRight: 10 } : { marginLeft: 10 },
                    ]}
                  >
                    {st.label}
                  </Text>
                </View>
              ))}
            </View>
            <LargeButton
              label={t("registerAsDonor")}
              onPress={() => router.push("/(tabs)/profile")}
              height={52}
            />
          </DCard>

          <SectionLabel style={{ marginTop: 22, marginBottom: 10 }}>
            {t("dhBeforeYouDecide")}
          </SectionLabel>
          <Accordion
            initialOpen={1}
            items={[
              { q: t("dhFaqSafeQ"), a: t("dhFaqSafeA") },
              { q: t("dhFaqEligibleQ"), a: t("dhFaqEligibleA") },
              { q: t("dhFaqNumberQ"), a: t("dhFaqNumberA") },
            ]}
          />
        </ScrollView>
      </View>
    );
  }

  const eligible = !!donor?.isAvailable;
  const lastDate = donor?.lastDonationDate
    ? shortDate(donor.lastDonationDate)
    : null;
  const clearedDate = donor?.nextAvailableDate
    ? shortDate(donor.nextAvailableDate)
    : null;
  const bandSub = eligible
    ? lastDate && clearedDate
      ? t("dhClearedSince")
          .replace("{last}", lastDate)
          .replace("{since}", clearedDate)
      : lastDate
        ? `${t("lastDonationOn")} ${lastDate}`
        : t("dhNoDonationYet")
    : clearedDate
      ? t("dhEligibleAgain").replace("{date}", clearedDate)
      : lastDate
        ? `${t("lastDonationOn")} ${lastDate}`
        : "";
  const place = donor?.district ?? donor?.province ?? "";
  const meta = [
    place,
    t("dhDonationsCount").replace("{n}", String(donor?.livesSaved ?? 0)),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <GlowBackground color={d.teal} dark={d.dark} />
      <HomeHeader compact />
      <ModeSwitch />
      <ScrollView
        {...coachScroll.props}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* Status band — blood group, name and eligibility sit where a
            returning user looks first. */}
        <View ref={statusCoachRef} collapsable={false}>
        {statusState === "loading" ? (
          <ProfileCardSkeleton rowDir={rowDir} />
        ) : statusState === "error" ? (
          <DCard style={{ padding: 16, alignItems: "center" }}>
            <Icon
              name="cloud-offline-outline"
              size={30}
              tone="secondary"
              style={{ marginBottom: 10 }}
            />
            <Text
              style={{
                ...textStyle("button"),
                color: d.ink,
                marginBottom: 4,
                textAlign: "center",
              }}
            >
              {t("homeLoadErrorTitle")}
            </Text>
            <Text
              style={{
                ...textStyle("body"),
                color: d.text2,
                textAlign: "center",
                marginBottom: 14,
              }}
            >
              {t("donorsLoadErrorBody")}
            </Text>
            <SmallButton
              label={t("retryLabel")}
              variant="outline"
              ink
              height={40}
              onPress={retryStatus}
            />
          </DCard>
        ) : (
          <DCard
            style={{
              overflow: "hidden",
              borderColor: d.dark ? d.border : "#BFE6DC",
            }}
          >
            <LinearGradient
              pointerEvents="none"
              colors={d.dark ? ["#0F2B27", d.surface] : ["#C9EEE5", "#F6FCFA"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <View style={[styles.profileTop, { flexDirection: rowDir }]}>
              <BloodDrop label={donor?.bloodType ?? "—"} />
              <View
                style={[
                  { flex: 1 },
                  isRTL ? { marginRight: 14 } : { marginLeft: 14 },
                ]}
              >
                <View
                  style={[
                    styles.donorPill,
                    {
                      backgroundColor: "#D2405D",
                      alignSelf: isRTL ? "flex-end" : "flex-start",
                    },
                  ]}
                >
                  <Text
                    style={{
                      ...textStyle("bodySmall", "bold"),
                      color: d.onTeal,
                      fontSize: 11,
                    }}
                  >
                    {t("donorPillLabel")}
                  </Text>
                </View>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.profileName,
                    { color: d.ink, textAlign: align },
                  ]}
                >
                  {user?.name ?? donor?.fullName ?? t("donorFallbackName")}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.profileMeta,
                    { color: d.muted, textAlign: align },
                  ]}
                >
                  {meta}
                </Text>
              </View>
            </View>
            <View
              style={[
                styles.band,
                {
                  flexDirection: rowDir,
                  backgroundColor: eligible ? d.okBg : d.warnBg,
                  borderColor: eligible ? d.okBorder : d.warnBorder,
                  overflow: "hidden",
                },
              ]}
            >
              <LinearGradient
                colors={[d.surface, d.surface]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={StyleSheet.absoluteFill}
              />
              {eligible ? (
                <Icon
                  name="checkmark-circle-outline"
                  size={34}
                  color={d.logoBottom}
                />
              ) : (
                <Icon symbol="schedule" size="large" color={d.warnIcon} />
              )}
              <View
                style={[
                  { flex: 1 },
                  isRTL ? { marginRight: 12 } : { marginLeft: 12 },
                ]}
              >
                <Text
                  style={[
                    styles.bandTitle,
                    {
                      color: eligible ? d.okText : d.warnText,
                      textAlign: align,
                    },
                  ]}
                >
                  {eligible ? t("eligibleToDonate") : t("notEligibleYet")}
                </Text>
                {!!bandSub && (
                  <Text
                    style={[
                      styles.bandSub,
                      {
                        color: eligible ? d.okText : d.warnText,
                        textAlign: align,
                      },
                    ]}
                  >
                    {bandSub}
                  </Text>
                )}
              </View>
            </View>
          </DCard>
        )}
        </View>

        {/* Available for new requests (board 10). */}
        {statusState === "ready" ? (
          <View ref={switchCoachRef} collapsable={false}>
            <LifecycleAvailabilitySwitch donor={donor} onChanged={retryStatus} />
          </View>
        ) : null}

        {/* Four tiles, Needs your reply, Waiting on the seeker, completed summary (E). */}
        <View ref={tilesCoachRef} collapsable={false}>
          <LifecycleDonorHome />
        </View>

        <View style={{ height: 5 }} />
        <SectionLabel style={{ marginBottom: 10 }}>
          {t("quickActionsTitle")}
        </SectionLabel>
        <View style={styles.actionsGrid}>
          <QuickAction
            icon="badge"
            kind="red"
            label={t("donorCardShort")}
            color={d.red}
            onPress={() => router.push("/donor-card")}
          />
          <QuickAction
            icon="groups"
            ionIcon="star-outline"
            kind="amber"
            label={t("ourHeroes")}
            color={d.amber}
            onPress={() => router.push("/heroes")}
          />
        </View>
        <View ref={servicesCoachRef} collapsable={false}>
          <DirectoryGrid />
        </View>

        <RescueEmergency />

      </ScrollView>
      <CoachMarks
        active={statusState === "ready"}
        screen="donor-home"
        scroller={coachScroll.scroller}
        steps={[
          { title: t("coachDonorStatusTitle"), description: t("coachDonorStatusBody"), target: statusCoachRef },
          { title: t("coachDonorSwitchTitle"), description: t("coachDonorSwitchBody"), target: switchCoachRef },
          { title: t("coachDonorTilesTitle"), description: t("coachDonorTilesBody"), target: tilesCoachRef },
          { title: t("coachHomeDirectoriesTitle"), description: t("coachHomeDirectoriesBody"), target: servicesCoachRef },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  profileTop: { alignItems: "center", padding: 16 },
  donorPill: {
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginBottom: 6,
  },
  bigTag: {
    width: 62,
    height: 62,
    borderRadius: 20,
    borderWidth: 1,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  bigTagText: { ...textStyle("h2", "bold", "mono") },
  profileName: { ...textStyle("h3", "bold") },
  profileMeta: {
    ...textStyle("label", "regular"),
    marginTop: 1,
  },
  band: {
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    marginHorizontal: 14,
    marginBottom: 14,
  },
  bandTitle: { ...textStyle("button") },
  bandSub: { ...textStyle("label", "regular"), marginTop: 1 },

  actionsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  actionWrap: { width: "48.5%", marginBottom: 10 },
  dirWrap: { width: "48.5%", marginBottom: 10 },
  dirTile: { padding: 14, minHeight: 128 },
  dirIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  dirTitle: { ...textStyle("body", "semibold") },
  dirSub: { ...textStyle("bodySmall"), marginTop: 2 },
  actionTile: { height: 54, alignItems: "center", paddingHorizontal: 14 },
  actionLabel: {
    flexShrink: 1,
    ...textStyle("body", "semibold"),
  },

  incomplete: {
    ...textStyle("bodySmall", "semibold", "mono"),
  },
  finishTitle: {
    ...textStyle("h2"),
    marginTop: 14,
  },
  finishBody: {
    ...textStyle("bodyLarge", "regular"),
    marginTop: 10,
  },
  stepCircle: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5 },
  stepLabel: { ...textStyle("body") },

  accRow: {
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 16,
  },
  accQ: { flex: 1, ...textStyle("button") },
  accA: {
    ...textStyle("body"),
    paddingHorizontal: 14,
    paddingBottom: 16,
    marginTop: -4,
  },

  note: {
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginTop: 14,
  },
  noteText: { flex: 1, ...textStyle("body") },
});
