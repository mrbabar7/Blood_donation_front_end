// What a seeker sees on a donor's profile. Every part shows only what the server sent; a part
// without data is left out or says that there is nothing yet.
import React from "react";
import { StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import AppText from "../components/AppText";
import FadeUp from "../components/FadeUp";
import Icon from "../components/Icon";
import LineIcon from "../components/LineIcon";
import Skeleton from "../components/Skeleton";
import UserAvatar from "../components/UserAvatar";
import { FooterBar } from "../components/StickyFooter";
import { Card } from "../components/DesignKit";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { recoveryClock } from "./donorDetails";

const AVATAR = 76;

function useSide() {
  const { t, isRTL } = useLanguage();
  // A line that begins with a name in Latin letters is still an Urdu line
  const line = (text: string) => (isRTL ? `\u200F${text}` : text);
  return { line, t, isRTL, align: isRTL ? "right" : "left", row: isRTL ? "row-reverse" : "row", start: isRTL ? "flex-end" : "flex-start" } as const;
}

export type DonorStanding = "available" | "resting" | "not_now";

/** Who the donor is: photo, blood group, name, place, and whether they can be asked now. */
export function DonorHero({ name, photo, group, place, distance, standing, online, verified, rank }: {
  name: string;
  photo?: string;
  group: string;
  place: string;
  distance: string | null;
  standing: DonorStanding;
  online: boolean;
  verified: boolean;
  rank: string | null;
}) {
  const d = useDesign();
  const { line, t, isRTL, align, row } = useSide();
  const state = {
    available: { dot: "#4CC38A", label: t("availableLabel") },
    resting: { dot: "#F0B95A", label: t("restingLabel") },
    not_now: { dot: "#B8C7C3", label: t("availNotAcceptingNow") },
  }[standing];
  return (
    <LinearGradient testID="donor-hero" colors={[d.heroCard, d.heroDeep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
      <View style={[styles.heroTop, { flexDirection: row }]}>
        <View style={[styles.ring, { backgroundColor: d.heroDeep }]}>
          <UserAvatar name={name} uri={photo} size={AVATAR} />
          {online ? <View style={[styles.online, isRTL ? { left: 0 } : { right: 0 }, { borderColor: d.heroCard }]} /> : null}
        </View>
        <View accessible accessibilityLabel={`${t("bloodGroupLabel2")} ${group}`} style={styles.group}>
          <LineIcon name="drop" size={18} color="#C4223B" weight={2} />
          <AppText variant="h2" weight="bold" numberOfLines={1} maxFontSizeMultiplier={1.15} style={styles.groupText}>{group.replace("-", "\u2212")}</AppText>
        </View>
      </View>
      <View style={{ gap: 6 }}>
        <AppText variant="h2" weight="bold" accessibilityRole="header" numberOfLines={3} style={[styles.name, { textAlign: align }]}>{name}</AppText>
        {place || distance ? (
          <View style={{ flexDirection: row, alignItems: "flex-start", gap: 6 }}>
            <View style={{ paddingTop: isRTL ? 4 : 1 }}><LineIcon name="pin" size={18} color={d.heroText} /></View>
            <AppText variant="body" weight="medium" style={{ flex: 1, color: d.heroText, textAlign: align }}>{line([place, distance && line(distance)].filter(Boolean).join(" · "))}</AppText>
          </View>
        ) : null}
      </View>
      <View style={[styles.chips, { flexDirection: row }]}>
        <HeroChip label={state.label} dot={state.dot} />
        <HeroChip label={t(online ? "onlineNowLabel" : "offlineLabel").replace(/^●\s*/, "")} />
        {verified ? <HeroChip label={t("verifiedDonorBadge")} icon="shield-checkmark" /> : null}
        {rank ? <HeroChip label={rank} icon="trophy-outline" /> : null}
      </View>
    </LinearGradient>
  );
}

function HeroChip({ label, dot, icon }: { label: string; dot?: string; icon?: React.ComponentProps<typeof Icon>["name"] }) {
  const { line, row } = useSide();
  return (
    <View style={[styles.chip, { flexDirection: row }]}>
      {dot ? <View style={[styles.chipDot, { backgroundColor: dot }]} /> : null}
      {icon ? <Icon name={icon} size={14} color="#FFFFFF" /> : null}
      <AppText variant="label" weight="semibold" style={{ color: "#FFFFFF", flexShrink: 1 }}>{line(label)}</AppText>
    </View>
  );
}

/** Two or three numbers side by side. */
export function DonorStats({ items }: { items: { key: string; value: string; label: string; star?: boolean }[] }) {
  const d = useDesign();
  const { row } = useSide();
  return (
    <Card style={{ padding: 0 }}>
      <View style={{ flexDirection: row, paddingVertical: 16 }}>
        {items.map((x, i) => (
          <React.Fragment key={x.key}>
            {i ? <View style={{ width: 1, backgroundColor: d.divider }} /> : null}
            <View testID={`donor-stat-${x.key}`} accessible accessibilityLabel={`${x.label}: ${x.value}`} style={styles.stat}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                {x.star ? <Icon name="star" size={18} color={d.amber} /> : null}
                <AppText variant="h2" weight="bold" numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ color: d.ink }}>{x.value}</AppText>
              </View>
              <AppText variant="bodySmall" weight="medium" style={{ color: d.text2, textAlign: "center" }}>{x.label}</AppText>
            </View>
          </React.Fragment>
        ))}
      </View>
    </Card>
  );
}

export function DonorSection({ title, children }: { title: string; children: React.ReactNode }) {
  const d = useDesign();
  const { align } = useSide();
  return (
    <View style={{ gap: 10 }}>
      <AppText variant="h4" weight="bold" accessibilityRole="header" style={{ color: d.ink, textAlign: align, paddingHorizontal: 4 }}>{title}</AppText>
      {children}
    </View>
  );
}

/** Something to know before asking this donor. */
export function DonorNote({ icon, tone = "info", children, testID }: { icon: React.ComponentProps<typeof Icon>["name"]; tone?: "info" | "warn" | "ok"; children: string; testID?: string }) {
  const d = useDesign();
  const { line, align, row } = useSide();
  const c = { info: [d.tealTint, d.teal, d.ink], warn: [d.warnBg, d.warnIcon, d.warnText], ok: [d.okBg, d.okIcon, d.okText] }[tone];
  return (
    <View testID={testID} style={[styles.note, { flexDirection: row, backgroundColor: c[0] }]}>
      <Icon name={icon} size={20} color={c[1]} />
      <AppText variant="body" weight="medium" style={{ flex: 1, color: c[2], textAlign: align }}>{line(children)}</AppText>
    </View>
  );
}

/** A donor who rests after a donation: until when, and how far along. */
export function DonorRest({ first, group, last, next, from, until, now, percent, date }: {
  first: string;
  group: string;
  last: string | null;
  next: string | null;
  /** The rest in milliseconds; NaN when the server didn't say. */
  from: number;
  until: number;
  now: number;
  /** The server's own figure, for when the start is not known. */
  percent?: number | null;
  date: (iso: string) => string;
}) {
  const d = useDesign();
  const { line, t, isRTL, align, row } = useSide();
  const left = recoveryClock(from, until, now, percent);
  const day = (label: string, iso: string) => (
    <View style={{ flex: 1, gap: 2 }}>
      <AppText variant="label" style={{ color: d.warnText, textAlign: align }}>{label}</AppText>
      <AppText variant="body" weight="bold" style={{ color: d.warnText, textAlign: align }}>{date(iso)}</AppText>
    </View>
  );
  return (
    <View testID="donor-rest" style={[styles.rest, { backgroundColor: d.warnBg, borderColor: d.warnBorder }]}>
      <View style={{ flexDirection: row, alignItems: "center", gap: 10 }}>
        <Icon symbol="hourglass" size={22} color={d.warnIcon} />
        <AppText variant="h4" weight="bold" accessibilityRole="header" style={{ flex: 1, color: d.warnText, textAlign: align }}>{t("restingProfileTitle")}</AppText>
      </View>
      <AppText variant="body" style={{ color: d.warnText, textAlign: align }}>{line(t("restingProfileIntro").replace("{name}", first))}</AppText>
      {left ? (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: row, alignItems: "flex-end", justifyContent: "space-between", flexWrap: "wrap", gap: 4 }}>
            <View>
              <AppText variant="label" style={{ color: d.warnText, textAlign: align }}>{t("timeRemainingLabel")}</AppText>
              <AppText variant="h2" weight="bold" maxFontSizeMultiplier={1.15} style={{ color: d.warnText, textAlign: align }}>
                {t("countdownTemplate").replace("{d}", String(left.days)).replace("{h}", String(left.hours)).replace("{m}", String(left.minutes))}
              </AppText>
            </View>
            {left.percent === null ? null : <AppText variant="label" weight="semibold" style={{ color: d.warnText }}>{t("recoveryPercentTemplate").replace("{p}", String(left.percent))}</AppText>}
          </View>
          {left.percent === null ? null : (
            <View accessible accessibilityRole="progressbar" accessibilityLabel={t("recoveryProgressLabel")} accessibilityValue={{ min: 0, max: 100, now: left.percent }} style={[styles.track, { backgroundColor: d.warnBorder }]}>
              <View style={{ height: "100%", borderRadius: 4, width: `${left.percent}%`, backgroundColor: d.warnIcon, alignSelf: isRTL ? "flex-end" : "flex-start" }} />
            </View>
          )}
        </View>
      ) : null}
      {last || next ? (
        <View style={{ flexDirection: row, gap: 12 }}>
          {last ? day(t("lastDonationLabel"), last) : null}
          {next ? day(t("nextAvailableLabel"), next) : null}
        </View>
      ) : null}
      {next ? <AppText variant="label" style={{ color: d.warnText, textAlign: align }}>{t("restingAvailabilityNote").replace("{date}", date(next)).replace("{group}", `\u2066${group}\u2069`)}</AppText> : null}
    </View>
  );
}

export function Nothing({ icon, children }: { icon: React.ComponentProps<typeof Icon>["name"]; children: string }) {
  const d = useDesign();
  const { align, row } = useSide();
  return (
    <Card style={{ padding: 16 }}>
      <View style={{ flexDirection: row, alignItems: "center", gap: 12 }}>
        <View style={[styles.tile, { backgroundColor: d.canvasAlt }]}><Icon name={icon} size={20} color={d.muted} /></View>
        <AppText variant="body" style={{ flex: 1, color: d.text2, textAlign: align }}>{children}</AppText>
      </View>
    </Card>
  );
}

export type DonorReviews = {
  average: number | null;
  count: number;
  breakdown?: Record<string, number>;
  recent?: { rating: number; date: string | null; reviewerCity: string | null }[];
};

/** Star ratings only; whoever gave them is shown as a city. */
export function DonorRatings({ reviews, date }: { reviews?: DonorReviews; date: (iso: string) => string }) {
  const d = useDesign();
  const { line, t, align, row, start } = useSide();
  if (!reviews?.count || reviews.average == null) return <Nothing icon="star-outline">{t("donorNoReviewsYet")}</Nothing>;
  const { average, breakdown, recent = [] } = reviews;
  const total = [1, 2, 3, 4, 5].reduce((sum, n) => sum + (breakdown?.[n] ?? 0), 0);
  return (
    <Card style={{ padding: 16 }}>
      <View style={{ flexDirection: row, alignItems: "center", gap: 18 }}>
        <View style={{ alignItems: "center", gap: 4 }}>
          <AppText variant="h1" weight="bold" maxFontSizeMultiplier={1.15} style={{ color: d.ink }}>{average.toFixed(1)}</AppText>
          <View style={{ flexDirection: row }}>
            {[1, 2, 3, 4, 5].map((n) => <Icon key={n} name={n <= Math.round(average) ? "star" : "star-outline"} size={14} color={d.amber} />)}
          </View>
          <AppText variant="bodySmall" style={{ color: d.text2 }}>{t("ratingsCountTemplate").replace("{n}", String(reviews.count))}</AppText>
        </View>
        {total ? (
          <View style={{ flex: 1, gap: 6 }}>
            {[5, 4, 3, 2, 1].map((n) => (
              <View key={n} style={{ flexDirection: row, alignItems: "center", gap: 8 }}>
                <AppText variant="bodySmall" weight="semibold" style={{ width: 10, textAlign: "center", color: d.text2 }}>{n}</AppText>
                <View style={[styles.track, { flex: 1, backgroundColor: d.track }]}>
                  <View style={{ height: "100%", borderRadius: 4, alignSelf: start, width: `${((breakdown?.[n] ?? 0) / total) * 100}%`, backgroundColor: d.amber }} />
                </View>
              </View>
            ))}
          </View>
        ) : null}
      </View>
      {recent.map((r, i) => (
        <View key={i} style={[styles.line, { flexDirection: row, borderTopColor: d.divider }, i === 0 && { marginTop: 14 }]}>
          <Icon name="star" size={15} color={d.amber} />
          <AppText variant="body" weight="bold" style={{ color: d.ink }}>{r.rating}</AppText>
          <AppText variant="body" style={{ flex: 1, color: d.text2, textAlign: align }}>{line(r.reviewerCity ? t("reviewerTemplate").replace("{city}", r.reviewerCity) : t("reviewerAnon"))}</AppText>
          {r.date ? <AppText variant="bodySmall" style={{ color: d.muted }}>{date(r.date)}</AppText> : null}
        </View>
      ))}
    </Card>
  );
}

/** Donations on record, the newest first; whoever received one is shown as a city. */
export function DonorHistory({ entries, date }: { entries?: { date: string; recipientCity: string | null }[]; date: (iso: string) => string }) {
  const d = useDesign();
  const { line, t, align, row } = useSide();
  if (!entries?.length) return <Nothing icon="water-outline">{t("noHistoryYet")}</Nothing>;
  return (
    <Card style={{ padding: 16 }}>
      {entries.map((e, i) => {
        const last = i === entries.length - 1;
        return (
          <View key={i} style={{ flexDirection: row, gap: 12 }}>
            <View style={{ alignItems: "center", width: 28 }}>
              <View style={[styles.step, { backgroundColor: d.redTint }]}><LineIcon name="drop" size={15} color={d.red} weight={2} /></View>
              {last ? null : <View style={{ flex: 1, width: 2, backgroundColor: d.divider }} />}
            </View>
            <View style={{ flex: 1, paddingTop: 3, paddingBottom: last ? 0 : 18, gap: 2 }}>
              <AppText variant="body" weight="semibold" style={{ color: d.ink, textAlign: align }}>{line(e.recipientCity ? t("donatedToTemplate").replace("{city}", e.recipientCity) : t("donatedToAnon"))}</AppText>
              <AppText variant="bodySmall" style={{ color: d.muted, textAlign: align }}>{date(e.date)}</AppText>
            </View>
          </View>
        );
      })}
    </Card>
  );
}

export function DonorMilestones({ thresholds }: { thresholds: number[] }) {
  const d = useDesign();
  const { t, row } = useSide();
  return (
    <View style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
      {thresholds.map((n) => (
        <View key={n} style={[styles.milestone, { flexDirection: row, backgroundColor: d.okBg }]}>
          <Icon symbol="volunteerActivism" size={17} color={d.okIcon} />
          <AppText variant="label" weight="semibold" style={{ color: d.okText }}>{n === 1 ? t("milestoneFirstDonation") : t("milestoneTemplate").replace("{n}", String(n))}</AppText>
        </View>
      ))}
    </View>
  );
}

/** The parts of the page appear one after the other, once. */
export const Appear = ({ at, children }: { at: number; children: React.ReactNode }) => <FadeUp delay={at * 60} duration={320}>{children}</FadeUp>;

/** The shape of the page while the donor is being loaded; nothing on it is about a person. */
export function DonorProfileSkeleton() {
  const d = useDesign();
  const { t, row, start } = useSide();
  const onHero = { opacity: 0.22, backgroundColor: "#FFFFFF" };
  return (
    <>
      <View testID="donor-loading" accessible accessibilityRole="progressbar" accessibilityLabel={t("loading")} style={donorPage}>
        <View style={[styles.hero, { backgroundColor: d.heroCard }]}>
          <View style={[styles.heroTop, { flexDirection: row }]}>
            <Skeleton width={AVATAR + 6} height={AVATAR + 6} radius={44} style={onHero} />
            <Skeleton width={84} height={48} radius={18} style={onHero} />
          </View>
          <View style={{ gap: 12, alignItems: start }}>
            <Skeleton width="62%" height={22} style={onHero} />
            <Skeleton width="46%" height={14} style={onHero} />
          </View>
          <View style={[styles.chips, { flexDirection: row }]}>
            <Skeleton width={96} height={30} radius={15} style={onHero} />
            <Skeleton width={72} height={30} radius={15} style={onHero} />
          </View>
        </View>
        <Card style={{ padding: 0 }}>
          <View style={{ flexDirection: row, paddingVertical: 16 }}>
            {[0, 1].map((i) => <View key={i} style={[styles.stat, { gap: 8 }]}><Skeleton width={44} height={22} /><Skeleton width={72} height={12} /></View>)}
          </View>
        </Card>
        {[0, 1].map((i) => (
          <View key={i} style={{ gap: 12, alignItems: start }}>
            <Skeleton width={140} height={16} />
            <Card style={{ padding: 16, alignSelf: "stretch" }}>
              <View style={{ gap: 10, alignItems: start }}><Skeleton height={14} /><Skeleton width="70%" height={14} /></View>
            </Card>
          </View>
        ))}
      </View>
      <FooterBar><Skeleton height={54} radius={27} /></FooterBar>
    </>
  );
}

export const donorPage = { flex: 1, width: "100%", maxWidth: 640, alignSelf: "center", paddingHorizontal: 16, paddingTop: 6, paddingBottom: 28, gap: 18 } as const;

const styles = StyleSheet.create({
  hero: { borderRadius: 28, padding: 18, gap: 14 },
  heroTop: { alignItems: "center", justifyContent: "space-between" },
  ring: { borderWidth: 3, borderRadius: 44, borderColor: "rgba(255,255,255,0.9)" },
  online: { position: "absolute", bottom: 0, width: 18, height: 18, borderRadius: 9, borderWidth: 3, backgroundColor: "#4CC38A" },
  group: { flexDirection: "row", alignItems: "center", gap: 6, height: 48, paddingHorizontal: 14, borderRadius: 18, backgroundColor: "#FFFFFF" },
  groupText: { color: "#C4223B" },
  name: { color: "#FFFFFF" },
  chips: { flexWrap: "wrap", gap: 8 },
  chip: { alignItems: "center", gap: 6, minHeight: 30, maxWidth: "100%", paddingHorizontal: 12, paddingVertical: 5, borderRadius: 15, backgroundColor: "rgba(255,255,255,0.14)" },
  chipDot: { width: 8, height: 8, borderRadius: 4 },
  stat: { flex: 1, minWidth: 0, alignItems: "center", gap: 2, paddingHorizontal: 6 },
  note: { alignItems: "center", gap: 12, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 14 },
  rest: { gap: 14, borderRadius: 22, borderWidth: 1, padding: 16 },
  track: { height: 8, borderRadius: 4, overflow: "hidden" },
  tile: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  line: { alignItems: "center", gap: 8, borderTopWidth: 1, paddingVertical: 11 },
  step: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  milestone: { alignItems: "center", gap: 7, minHeight: 36, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 18 },
});
