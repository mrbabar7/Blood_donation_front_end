import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { miscApi } from "../src/api/misc";
import { apiError } from "../src/api/client";
import AppText from "../src/components/AppText";
import { Card, DetailHeader, LargeButton } from "../src/components/DesignKit";
import Icon from "../src/components/Icon";
import KeyboardFormView from "../src/components/KeyboardFormView";
import { SettingsCard, SettingsFailed, SettingsHeading, SettingsNote, settingsPage } from "../src/components/SettingsKit";
import Skeleton from "../src/components/Skeleton";
import TextBox from "../src/components/TextBox";
import UserAvatar from "../src/components/UserAvatar";
import { useAlert } from "../src/context/AlertContext";
import { useAuth } from "../src/context/AuthContext";
import { useLanguage } from "../src/context/LanguageContext";
import { useRole } from "../src/context/RoleContext";
import { useDesign } from "../src/theme/redesign";
import { timeAgo } from "../src/utils/timeAgo";

const STARS = [1, 2, 3, 4, 5];
const COMMENT_MAX = 500; // the server's limit

type Review = {
  _id: string;
  name: string;
  city?: string;
  role: string;
  rating: number;
  comment: string;
  createdAt?: string;
  updatedAt?: string;
  // Moderation + team reply (set from the admin dashboard). Absent on older reviews.
  moderationStatus?: "pending" | "approved" | "rejected";
  rejectionReason?: string;
  adminReply?: { text?: string; byName?: string } | null;
};

// Reviews are fetched newest-first, a page at a time (server-side cursor pagination).
const REVIEW_PAGE_SIZE = 12;

const mergeReviews = (prev: Review[], incoming: Review[]) => {
  const seen = new Set(prev.map((r) => r._id));
  return [...prev, ...incoming.filter((r) => !seen.has(r._id))];
};

export default function Reviews() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  const { token } = useAuth();
  const { mode } = useRole();

  const [reviews, setReviews] = useState<Review[]>([]);
  const [avgRating, setAvgRating] = useState(0);
  const [count, setCount] = useState(0);
  const [rating, setRating] = useState(0); // 0 until a star is tapped
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [loaded, setLoaded] = useState(false);
  // Summary over ALL published reviews (the list below only holds loaded pages).
  const [distribution, setDistribution] = useState<Record<
    string,
    number
  > | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(false); // first page failed
  const [moreError, setMoreError] = useState(false); // a later page failed
  const cursorRef = useRef<string | null>(null);
  const hasMoreRef = useRef(false);
  const loadingMoreRef = useRef(false);
  const epochRef = useRef(0); // bumped on every first-page load; stale responses are dropped
  const viewportH = useRef(0);
  const contentH = useRef(0);
  // The signed-in account's own review (one per account). While it exists the
  // posting form is hidden and this is shown in a dedicated card at the top.
  const [myReview, setMyReview] = useState<Review | null>(null);
  const [editing, setEditing] = useState(false);
  // Turned off in Admin: existing reviews can be read, new ones can't be written.
  const [open, setOpen] = useState(true);
  useEffect(() => {
    miscApi.getAppConfig().then((res) => setOpen(res.data.config?.reviewsEnabled !== false)).catch(() => {});
  }, []);

  // First page: replaces the list and refreshes the summary. Also the retry path.
  const load = () => {
    const epoch = ++epochRef.current;
    loadingMoreRef.current = false;
    setLoadingMore(false);
    setMoreError(false);
    setLoadError(false);
    // The public list and the account's own review load side by side; a failure
    // fetching the own review must never block the list (and vice versa).
    const mine = token
      ? miscApi
          .getMyReview()
          .then((res) => setMyReview(res.data.review ?? null))
          .catch(() => {})
      : Promise.resolve();
    const list = miscApi
      .getReviewsPage({ limit: REVIEW_PAGE_SIZE })
      .then((res) => {
        if (epoch !== epochRef.current) return;
        setReviews(res.data.reviews ?? []);
        setAvgRating(res.data.avgRating ?? 0);
        setCount(res.data.count ?? 0);
        setDistribution(res.data.distribution ?? null);
        cursorRef.current = res.data.nextCursor ?? null;
        hasMoreRef.current = !!res.data.hasMore && !!res.data.nextCursor;
        setHasMore(hasMoreRef.current);
        setLoadError(false);
      })
      .catch(() => {
        if (epoch !== epochRef.current) return;
        setLoadError(true);
      });
    Promise.all([list, mine]).finally(() => setLoaded(true));
  };

  useEffect(load, []);

  // Older reviews: appended, de-duplicated by _id, one request at a time.
  const loadMore = useCallback(async () => {
    if (loadingMoreRef.current || !hasMoreRef.current || !cursorRef.current)
      return;
    const epoch = epochRef.current;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setMoreError(false);
    try {
      const res = await miscApi.getReviewsPage({
        limit: REVIEW_PAGE_SIZE,
        cursor: cursorRef.current,
      });
      if (epoch !== epochRef.current) return;
      cursorRef.current = res.data.nextCursor ?? null;
      hasMoreRef.current = !!res.data.hasMore && !!res.data.nextCursor;
      setHasMore(hasMoreRef.current);
      setReviews((prev) => mergeReviews(prev, res.data.reviews ?? []));
    } catch {
      if (epoch === epochRef.current) setMoreError(true);
    } finally {
      if (epoch === epochRef.current) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }, []);

  // If the loaded rows don't fill the screen no scroll event can fire — keep
  // pulling pages until they do (or the end is reached).
  const fillIfShort = useCallback(() => {
    if (
      hasMoreRef.current &&
      !loadingMoreRef.current &&
      viewportH.current > 0 &&
      contentH.current > 0 &&
      contentH.current < viewportH.current + 120
    ) {
      loadMore();
    }
  }, [loadMore]);

  const onScroll = (e: any) => {
    const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
    if (
      contentSize.height - (layoutMeasurement.height + contentOffset.y) < 400 &&
      !moreError
    )
      loadMore();
  };

  // Keeps the screen in step with a create / edit / delete straight away,
  // without waiting for a refetch: the own review is swapped in or out of local
  // state, and the public list + average are patched to match.
  const applyOwnReview = (next: Review | null) => {
    setMyReview(next);
    setReviews((prev) => {
      const without = prev.filter(
        (r) => r._id !== (next?._id ?? myReview?._id),
      );
      return next ? [next, ...without] : without;
    });
  };

  const submit = async () => {
    if (!comment.trim()) return alert(t("addCommentFirst"));
    setSubmitting(true);
    try {
      const res = await miscApi.submitReview({
        role: mode === "donor" ? "donor" : "seeker", // shown under the name
        rating,
        comment: comment.trim(),
      });
      applyOwnReview(res.data.review);
      setComment("");
      setRating(0);
      load();
    } catch (err: any) {
      // Backend enforces one review per account — if one already exists (e.g.
      // posted from another device) switch to the "Your Review" card.
      if (err?.response?.status === 409 && err.response.data?.review) {
        applyOwnReview(err.response.data.review);
        setComment("");
        alert(t("couldntSubmit"), t("rvAlreadyPosted"));
        load();
      } else {
        alert(t("couldntSubmit"), apiError(err).message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = () => {
    if (!myReview) return;
    setRating(Math.round(myReview.rating));
    setComment(myReview.comment);
    setEditing(true);
  };

  const cancelEdit = () => {
    setEditing(false);
    setComment("");
    setRating(0);
  };

  const saveEdit = async () => {
    if (!comment.trim()) return alert(t("addCommentFirst"));
    setSubmitting(true);
    try {
      const res = await miscApi.updateMyReview({
        rating,
        comment: comment.trim(),
      });
      applyOwnReview(res.data.review);
      setEditing(false);
      setComment("");
      setRating(0);
      load();
    } catch (err: any) {
      alert(t("rvCouldntUpdate"), apiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = () => {
    alert(t("rvDeleteTitle"), t("rvDeleteBody"), [
      { text: t("cancel"), style: "cancel" },
      {
        text: t("delete"),
        style: "destructive",
        onPress: async () => {
          setSubmitting(true);
          try {
            await miscApi.deleteMyReview();
            applyOwnReview(null);
            setEditing(false);
            setComment("");
            setRating(0);
            load();
          } catch (err: any) {
            // Already gone (e.g. deleted from another device) — just sync up.
            if (err?.response?.status === 404) {
              applyOwnReview(null);
              setEditing(false);
              load();
            } else {
              alert(t("rvCouldntDelete"), apiError(err).message);
            }
          } finally {
            setSubmitting(false);
          }
        },
      },
    ]);
  };

  // Share of all published reviews at each star level, from the server.
  const dist = [5, 4, 3, 2, 1].map((n) => ({ n, share: count > 0 ? (distribution?.[String(n)] ?? 0) / count : 0 }));
  // Everyone else's reviews: the account's own one has its own card.
  const otherReviews = useMemo(() => reviews.filter((r) => r._id !== myReview?._id), [reviews, myReview]);

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <DetailHeader title={t("reviewsRatings")} onBack={() => router.back()} />
      <KeyboardFormView
        style={{ backgroundColor: d.canvas }}
        contentContainerStyle={settingsPage}
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={200}
        onLayout={(e) => {
          viewportH.current = e.nativeEvent.layout.height;
          fillIfShort();
        }}
        onContentSizeChange={(_w, h) => {
          contentH.current = h;
          fillIfShort();
        }}
      >
        {!loaded ? (
          <Loading />
        ) : loadError && !reviews.length ? (
          <SettingsCard>
            <SettingsFailed
              testID="reviews-failed"
              title={t("couldntLoadReviews")}
              body={t("setLoadFailedBody")}
              onRetry={() => {
                setLoaded(false);
                load();
              }}
            />
          </SettingsCard>
        ) : (
          <View style={{ gap: 14 }}>
            {count > 0 ? <Summary average={avgRating} count={count} dist={dist} /> : null}

            {token && myReview && !editing ? <OwnReview review={myReview} busy={submitting} canEdit={open} onEdit={startEdit} onDelete={confirmDelete} /> : null}

            {token && open && (!myReview || editing) ? (
              <Card style={styles.card}>
                <AppText variant="h3" style={{ color: d.ink, textAlign: "center" }}>{t(editing ? "rvEditTitle" : "rvPrompt")}</AppText>
                <StarInput value={rating} onChange={setRating} disabled={submitting} />
                {rating === 0 ? (
                  <AppText variant="label" weight="regular" style={{ color: d.muted, textAlign: "center" }}>{t("rvTapStar")}</AppText>
                ) : (
                  <View style={{ gap: 14, marginTop: 6 }}>
                    <TextBox testID="review-text" label={t(editing ? "rvYourReview" : "writeAReview")} value={comment} onChangeText={setComment} placeholder={t("rvPlaceholder")} max={COMMENT_MAX} disabled={submitting} />
                    <LargeButton label={t(editing ? "saveChanges" : "rvPost")} loading={submitting} onPress={editing ? saveEdit : submit} />
                    <LargeButton label={t("cancel")} variant="outline" disabled={submitting} onPress={cancelEdit} />
                  </View>
                )}
              </Card>
            ) : null}

            {otherReviews.length ? (
              <View style={{ marginTop: 10 }}>
                <SettingsHeading>{t("rvWhatPeopleSay")}</SettingsHeading>
                <SettingsCard>
                  {otherReviews.map((r, i) => (
                    <ReviewRow key={r._id} review={r} last={i === otherReviews.length - 1} />
                  ))}
                </SettingsCard>
              </View>
            ) : !hasMore && !loadingMore && !myReview ? (
              <View testID="reviews-empty" style={styles.empty}>
                <View style={[styles.emptyTile, { backgroundColor: d.tealTint }]}>
                  <Icon name="star-outline" size={30} color={d.teal} />
                </View>
                <AppText variant="h3" style={{ color: d.ink, textAlign: "center" }}>{t("rvNoneTitle")}</AppText>
                <AppText variant="body" style={{ color: d.text2, textAlign: "center" }}>{t("rvNoneBody")}</AppText>
              </View>
            ) : null}

            {loadingMore ? (
              <ActivityIndicator style={{ marginVertical: 8 }} color={d.teal} />
            ) : moreError ? (
              <View testID="reviews-more-failed" style={{ gap: 10 }}>
                <AppText variant="body" style={{ color: d.text2, textAlign: "center" }}>{t("couldntLoadMoreReviews")}</AppText>
                <LargeButton label={t("profTryAgain")} variant="outline" onPress={loadMore} />
              </View>
            ) : null}
          </View>
        )}
      </KeyboardFormView>
    </View>
  );
}

function useSide() {
  const { t, isRTL } = useLanguage();
  return { t, isRTL, align: isRTL ? "right" : "left", row: isRTL ? "row-reverse" : "row" } as const;
}

function Stars({ value, size = 16 }: { value: number; size?: number }) {
  const d = useDesign();
  const { row } = useSide();
  return (
    <View accessible accessibilityLabel={`${value}/5`} style={{ flexDirection: row, gap: 2 }}>
      {STARS.map((n) => (
        <Icon key={n} name={n <= Math.round(value) ? "star" : "star-outline"} size={size} color={d.amber} />
      ))}
    </View>
  );
}

function StarInput({ value, onChange, disabled }: { value: number; onChange: (n: number) => void; disabled: boolean }) {
  const d = useDesign();
  const { t, row } = useSide();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t("rvTapStar")} style={{ flexDirection: row, justifyContent: "center", gap: 4, marginVertical: 10 }}>
      {STARS.map((n) => (
        <Pressable key={n} testID={`star-${n}`} onPress={() => onChange(n)} disabled={disabled} accessibilityRole="radio" accessibilityLabel={`${n}/5`} accessibilityState={{ checked: n === value }} style={styles.star}>
          <Icon name={n <= value ? "star" : "star-outline"} size={32} color={d.amber} />
        </Pressable>
      ))}
    </View>
  );
}

function Summary({ average, count, dist }: { average: number; count: number; dist: { n: number; share: number }[] }) {
  const d = useDesign();
  const { t, isRTL, row } = useSide();
  return (
    <Card style={styles.card}>
      <View testID="reviews-summary" style={{ flexDirection: row, alignItems: "center", gap: 20 }}>
        <View style={{ alignItems: isRTL ? "flex-end" : "flex-start", gap: 3 }}>
          <AppText variant="h1" style={{ color: d.ink }}>{average.toFixed(1)}</AppText>
          <Stars value={average} />
          <AppText variant="label" weight="regular" style={{ color: d.muted }}>{count === 1 ? t("rvCountOne") : t("rvCount").replace("{n}", String(count))}</AppText>
        </View>
        <View style={{ flex: 1, gap: 7 }}>
          {dist.map(({ n, share }) => (
            <View key={n} accessible accessibilityLabel={`${n}/5: ${Math.round(share * 100)}%`} style={{ flexDirection: row, alignItems: "center", gap: 8 }}>
              <AppText variant="caption" style={{ color: d.muted, width: 10, textAlign: "center" }}>{String(n)}</AppText>
              <View style={[styles.bar, { backgroundColor: d.track, alignItems: isRTL ? "flex-end" : "flex-start" }]}>
                <View style={{ width: `${share > 0 ? Math.max(3, share * 100) : 0}%`, height: 7, borderRadius: 4, backgroundColor: d.teal }} />
              </View>
            </View>
          ))}
        </View>
      </View>
    </Card>
  );
}

function TeamReply({ text }: { text: string }) {
  const d = useDesign();
  const { t, align } = useSide();
  return (
    <View style={[styles.reply, { backgroundColor: d.tealTint }]}>
      <AppText variant="label" weight="semibold" style={{ color: d.teal, textAlign: align }}>{t("rvTeamReply")}</AppText>
      <AppText variant="body" style={{ color: d.ink, textAlign: align }}>{text}</AppText>
    </View>
  );
}

function ReviewRow({ review: r, last }: { review: Review; last: boolean }) {
  const d = useDesign();
  const { t, align, row } = useSide();
  const role = t(r.role === "seeker" ? "seekerLabel" : r.role === "hospital" ? "rvRoleHospital" : "donorLabel");
  return (
    <View style={{ padding: 16, gap: 10, borderBottomColor: d.divider, borderBottomWidth: last ? 0 : 1 }}>
      <View style={{ flexDirection: row, alignItems: "center", gap: 12 }}>
        <UserAvatar name={r.name} size={44} backgroundColor={d.tealTint} textColor={d.teal} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText variant="button" numberOfLines={1} style={{ color: d.ink, textAlign: align }}>{r.name}</AppText>
          <AppText variant="label" weight="regular" numberOfLines={2} style={{ color: d.muted, textAlign: align }}>{[role, r.city, r.createdAt ? timeAgo(r.createdAt, t) : ""].filter(Boolean).join(" · ")}</AppText>
        </View>
        <Stars value={r.rating} size={15} />
      </View>
      <AppText variant="body" style={{ color: d.ink, textAlign: align }}>{r.comment}</AppText>
      {r.adminReply?.text ? <TeamReply text={r.adminReply.text} /> : null}
    </View>
  );
}

function OwnReview({ review: r, busy, canEdit, onEdit, onDelete }: { review: Review; busy: boolean; canEdit: boolean; onEdit: () => void; onDelete: () => void }) {
  const d = useDesign();
  const { t, align, row } = useSide();
  return (
    <Card style={styles.card}>
      <View testID="own-review" style={{ gap: 10 }}>
        <View style={{ flexDirection: row, alignItems: "center", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <AppText variant="h4" accessibilityRole="header" style={{ color: d.ink, textAlign: align }}>{t("rvYourReview")}</AppText>
            {r.createdAt ? <AppText variant="label" weight="regular" style={{ color: d.muted, textAlign: align }}>{timeAgo(r.createdAt, t)}</AppText> : null}
          </View>
          <Stars value={r.rating} />
        </View>
        <AppText variant="body" style={{ color: d.ink, textAlign: align }}>{r.comment}</AppText>
        {r.moderationStatus === "pending" ? <SettingsNote symbol="info">{t("rvPendingNote")}</SettingsNote> : null}
        {r.moderationStatus === "rejected" ? <SettingsNote symbol="warning" tone="warn">{[t("rvRejectedNote"), r.rejectionReason && `${t("rvRejectedReason")}: ${r.rejectionReason}`].filter(Boolean).join("\n")}</SettingsNote> : null}
        {r.adminReply?.text ? <TeamReply text={r.adminReply.text} /> : null}
        <View style={{ flexDirection: row, gap: 10, marginTop: 4 }}>
          {canEdit ? <LargeButton label={t("rvEdit")} variant="outline" disabled={busy} onPress={onEdit} style={{ flex: 1 }} /> : null}
          <LargeButton label={t("delete")} variant="outline" disabled={busy} onPress={onDelete} style={{ flex: 1 }} />
        </View>
      </View>
    </Card>
  );
}

function Loading() {
  const { t, row } = useSide();
  return (
    <View testID="reviews-loading" accessible accessibilityLabel={t("loadingPage")} style={{ gap: 14 }}>
      <Card style={styles.card}>
        <View style={{ flexDirection: row, gap: 20 }}>
          <Skeleton width={96} height={92} radius={14} />
          <View style={{ flex: 1, gap: 9, justifyContent: "center" }}>
            {STARS.map((n) => <Skeleton key={n} height={7} />)}
          </View>
        </View>
      </Card>
      <Card style={styles.card}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ flexDirection: row, gap: 12, marginTop: i ? 22 : 0 }}>
            <Skeleton width={44} height={44} radius={22} />
            <View style={{ flex: 1, gap: 9 }}>
              <Skeleton width="50%" height={14} />
              <Skeleton height={12} />
            </View>
          </View>
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, borderRadius: 20 },
  star: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  bar: { flex: 1, height: 7, borderRadius: 4, overflow: "hidden" },
  reply: { borderRadius: 14, padding: 12, gap: 2 },
  empty: { alignItems: "center", gap: 8, paddingTop: 36, paddingHorizontal: 12 },
  emptyTile: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", marginBottom: 6 },
});
