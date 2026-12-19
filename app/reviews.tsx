import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  TextInput,
  ActivityIndicator,
} from "react-native";
import { useRouter } from "expo-router";
import KeyboardFormView from "../src/components/KeyboardFormView";
import ScreenLoader from "../src/components/ScreenLoader";
import {
  Avatar,
  Card,
  DetailHeader,
  SmallButton,
} from "../src/components/DesignKit";
import { miscApi } from "../src/api/misc";
import { apiError } from "../src/api/client";
import { useAuth } from "../src/context/AuthContext";
import { useLanguage } from "../src/context/LanguageContext";
import { useAlert } from "../src/context/AlertContext";
import { timeAgo } from "../src/utils/timeAgo";
import { useDesign } from "../src/theme/redesign";
import { F } from "../src/theme/fonts";
import { BUTTON_RADIUS } from "../src/theme/tokens";
import { textStyle, inputStyle } from "../src/theme/typography";
import Icon from "../src/components/Icon";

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

  const [reviews, setReviews] = useState<Review[]>([]);
  const [avgRating, setAvgRating] = useState(0);
  const [count, setCount] = useState(0);
  const [rating, setRating] = useState(5);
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
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";

  // First page: replaces the list and refreshes the summary. Also the retry path.
  const load = () => {
    const epoch = ++epochRef.current;
    loadingMoreRef.current = false;
    setLoadingMore(false);
    setMoreError(false);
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
        role: "donor",
        rating,
        comment: comment.trim(),
      });
      applyOwnReview(res.data.review);
      setComment("");
      setRating(5);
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
    setRating(Math.round(myReview.rating) || 5);
    setComment(myReview.comment);
    setEditing(true);
  };

  const cancelEdit = () => {
    setEditing(false);
    setComment("");
    setRating(5);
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
      setRating(5);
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
            setRating(5);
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

  // Share of all reviews at each of the four top star levels, for the distribution bars.
  // Uses the server-side distribution over every published review; falls back to the
  // loaded rows only if the server didn't send one.
  const dist = useMemo(
    () =>
      [5, 4, 3, 2].map((n) => {
        if (distribution && count > 0)
          return { n, share: (distribution[String(n)] ?? 0) / count };
        return {
          n,
          share: reviews.length
            ? reviews.filter((r) => Math.round(r.rating) === n).length /
              reviews.length
            : 0,
        };
      }),
    [reviews, distribution, count],
  );
  // Everyone else's reviews — the account's own one lives in its own card.
  const otherReviews = useMemo(
    () => reviews.filter((r) => r._id !== myReview?._id),
    [reviews, myReview],
  );
  const roleLabel = (role: string) =>
    role === "seeker"
      ? t("seekerLabel")
      : role === "hospital"
        ? t("rvRoleHospital")
        : t("donorLabel");

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("rvTitle")} onBack={() => router.back()} />
      {!loaded ? (
        <ScreenLoader />
      ) : (
        <KeyboardFormView
          style={{ flex: 1, backgroundColor: d.canvasAlt }}
          contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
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
          {/* Summary: big average + stars + count, and the distribution bars. */}
          <Card style={[styles.summary, { flexDirection: rowDir }]}>
            <View
              style={{
                alignItems: isRTL ? "flex-end" : "flex-start",
                minWidth: 118,
              }}
            >
              <Text style={[styles.avg, { color: d.ink }]}>
                {count > 0 ? avgRating.toFixed(1) : "—"}
              </Text>
              <View style={{ flexDirection: rowDir, marginTop: 2 }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Icon
                    key={n}
                    name="star"
                    size={13}
                    color={n <= Math.round(avgRating) ? d.amber : d.dot}
                  />
                ))}
              </View>
              <Text style={[styles.countText, { color: d.muted }]}>
                {t("rvCount").replace("{n}", String(count))}
              </Text>
            </View>
            <View
              style={[
                { flex: 1, justifyContent: "center" },
                isRTL ? { marginRight: 14 } : { marginLeft: 14 },
              ]}
            >
              {dist.map((row) => (
                <View
                  key={row.n}
                  style={{
                    flexDirection: rowDir,
                    alignItems: "center",
                    marginVertical: 4,
                  }}
                >
                  <Text style={[styles.distN, { color: d.muted }]}>
                    {row.n}
                  </Text>
                  <View
                    style={[
                      styles.bar,
                      { backgroundColor: d.track, flexDirection: rowDir },
                      isRTL ? { marginRight: 10 } : { marginLeft: 10 },
                    ]}
                  >
                    <View
                      style={{
                        width: `${Math.max(row.share > 0 ? 3 : 0, row.share * 100)}%`,
                        height: 6,
                        borderRadius: 3,
                        backgroundColor: d.teal,
                      }}
                    />
                  </View>
                </View>
              ))}
            </View>
          </Card>

          {/* Own review — shown instead of the posting form once the account has one. */}
          {!!token && !!myReview && !editing && (
            <Card
              style={{
                padding: 16,
                marginTop: 14,
                borderColor: d.teal,
                backgroundColor: d.tealTint,
              }}
            >
              <View
                style={{
                  flexDirection: rowDir,
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <Text
                  style={[styles.cardTitle, { color: d.ink, textAlign: align }]}
                >
                  {t("rvYourReview")}
                </Text>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <Icon name="star" size="small" color={d.amber} />
                  <Text
                    style={[
                      styles.rScore,
                      { color: d.amber, marginHorizontal: 4 },
                    ]}
                  >
                    {Number(myReview.rating).toFixed(1)}
                  </Text>
                </View>
              </View>
              <View style={{ flexDirection: rowDir, marginTop: 8 }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Icon
                    key={n}
                    name="star"
                    size={16}
                    color={n <= Math.round(myReview.rating) ? d.amber : d.dot}
                    style={isRTL ? { marginLeft: 3 } : { marginRight: 3 }}
                  />
                ))}
              </View>
              <Text style={[styles.rBody, { color: d.ink, textAlign: align }]}>
                {myReview.comment}
              </Text>
              {myReview.moderationStatus === "pending" && (
                <Text
                  style={[
                    styles.rMeta,
                    { color: d.amber, textAlign: align, marginTop: 10 },
                  ]}
                >
                  {t("rvPendingNote")}
                </Text>
              )}
              {myReview.moderationStatus === "rejected" && (
                <Text
                  style={[
                    styles.rMeta,
                    { color: d.red, textAlign: align, marginTop: 10 },
                  ]}
                >
                  {t("rvRejectedNote")}
                  {myReview.rejectionReason
                    ? `\n${t("rvRejectedReason")}: ${myReview.rejectionReason}`
                    : ""}
                </Text>
              )}
              {!!myReview.adminReply?.text && (
                <View
                  style={{
                    marginTop: 12,
                    padding: 12,
                    borderRadius: 12,
                    backgroundColor: d.surface,
                    borderWidth: 1,
                    borderColor: d.teal,
                  }}
                >
                  <Text
                    style={[
                      styles.rMeta,
                      { color: d.teal, textAlign: align, marginBottom: 4 },
                    ]}
                  >
                    {t("rvTeamReply")}
                  </Text>
                  <Text
                    style={[
                      styles.rBody,
                      { color: d.ink, textAlign: align, marginTop: 0 },
                    ]}
                  >
                    {myReview.adminReply.text}
                  </Text>
                </View>
              )}
              {!!myReview.createdAt && (
                <Text
                  style={[
                    styles.rMeta,
                    { color: d.muted, textAlign: align, marginTop: 10 },
                  ]}
                >
                  {new Date(myReview.createdAt).toLocaleDateString(undefined, {
                    year: "numeric",
                    month: "short",
                    day: "numeric",
                  })}
                </Text>
              )}
              <View style={{ flexDirection: rowDir, marginTop: 14 }}>
                <SmallButton
                  label={t("rvEdit")}
                  variant="outline"
                  ink
                  onPress={startEdit}
                  disabled={submitting}
                  style={isRTL ? { marginLeft: 10 } : { marginRight: 10 }}
                />
                <SmallButton
                  label={t("delete")}
                  variant="dangerOutline"
                  onPress={confirmDelete}
                  disabled={submitting}
                />
              </View>
            </Card>
          )}

          {/* Write a review (new) or edit the own one — only for signed-in people, and
              never a second new review once the account already has one. */}
          {!!token && (!myReview || editing) && (
            <Card style={{ padding: 16, marginTop: 14 }}>
              <Text
                style={[styles.cardTitle, { color: d.ink, textAlign: align }]}
              >
                {editing ? t("rvEditTitle") : t("writeAReview")}
              </Text>
              <View
                style={{
                  flexDirection: rowDir,
                  marginTop: 12,
                  marginBottom: 14,
                }}
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <Pressable
                    key={n}
                    onPress={() => setRating(n)}
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityLabel={`${n}`}
                    accessibilityState={{ selected: n <= rating }}
                  >
                    <Icon
                      name="star-outline"
                      size={36}
                      color={n <= rating ? d.amber : d.dot}
                      style={isRTL ? { marginLeft: 10 } : { marginRight: 10 }}
                    />
                  </Pressable>
                ))}
              </View>
              <TextInput
                value={comment}
                onChangeText={setComment}
                multiline
                placeholder={t("rvPlaceholder")}
                placeholderTextColor={d.muted}
                textAlignVertical="top"
                style={[
                  styles.textarea,
                  {
                    borderColor: d.border,
                    color: d.ink,
                    textAlign: align,
                    backgroundColor: d.surface,
                  },
                ]}
              />
              <Pressable
                onPress={editing ? saveEdit : submit}
                disabled={submitting}
                accessibilityRole="button"
                style={[
                  styles.postBtn,
                  {
                    backgroundColor: d.buttonBottom,
                    opacity: submitting ? 0.6 : 1,
                  },
                  isRTL
                    ? { alignSelf: "flex-end" }
                    : { alignSelf: "flex-start" },
                ]}
              >
                <Text
                  style={{
                    ...textStyle("bodyLarge", "semibold"),
                    color: "#FFFFFF",
                  }}
                >
                  {submitting
                    ? t("preparingLabel")
                    : editing
                      ? t("saveChanges")
                      : t("rvPost")}
                </Text>
              </Pressable>
              {editing && (
                <SmallButton
                  label={t("cancel")}
                  variant="outline"
                  ink
                  height={44}
                  onPress={cancelEdit}
                  disabled={submitting}
                  style={{
                    marginTop: 10,
                    alignSelf: isRTL ? "flex-end" : "flex-start",
                  }}
                />
              )}
            </Card>
          )}

          {/* Review list — one bordered surface, rows divided by a hairline. */}
          <Card style={{ marginTop: 14, overflow: "hidden" }}>
            {otherReviews.length === 0 && loadError ? (
              <View style={{ padding: 16, alignItems: "center" }}>
                <Text
                  style={{
                    ...textStyle("body"),
                    color: d.text2,
                    textAlign: "center",
                  }}
                >
                  {t("couldntLoadReviews")}
                </Text>
                <SmallButton
                  label={t("retryLabel")}
                  variant="outline"
                  ink
                  style={{ marginTop: 10 }}
                  onPress={load}
                />
              </View>
            ) : otherReviews.length === 0 && !hasMore && !loadingMore ? (
              <Text
                style={{
                  ...textStyle("body"),
                  color: d.text2,
                  padding: 16,
                  textAlign: align,
                }}
              >
                {t("noReviewsYet")}
              </Text>
            ) : (
              otherReviews.map((r, i) => (
                <View
                  key={r._id}
                  style={[
                    styles.review,
                    i > 0 && { borderTopWidth: 1, borderTopColor: d.divider },
                  ]}
                >
                  <View style={{ flexDirection: rowDir, alignItems: "center" }}>
                    <Avatar letter={r.name ?? "?"} size={44} />
                    <View
                      style={[
                        { flex: 1 },
                        isRTL ? { marginRight: 12 } : { marginLeft: 12 },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.rName,
                          { color: d.ink, textAlign: align },
                        ]}
                      >
                        {r.name}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.rMeta,
                          { color: d.muted, textAlign: align },
                        ]}
                      >
                        {[
                          roleLabel(r.role),
                          r.city,
                          r.createdAt ? timeAgo(r.createdAt, t) : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </Text>
                    </View>
                    <View
                      style={{ flexDirection: "row", alignItems: "center" }}
                    >
                      <Icon name="star" size="small" color={d.amber} />
                      <Text
                        style={[
                          styles.rScore,
                          { color: d.amber, marginHorizontal: 4 },
                        ]}
                      >
                        {Number(r.rating).toFixed(1)}
                      </Text>
                    </View>
                  </View>
                  <Text
                    style={[styles.rBody, { color: d.ink, textAlign: align }]}
                  >
                    {r.comment}
                  </Text>
                  {!!r.adminReply?.text && (
                    <View
                      style={{
                        marginTop: 10,
                        paddingVertical: 8,
                        paddingHorizontal: 12,
                        borderRadius: 10,
                        backgroundColor: d.tealTint,
                        borderLeftWidth: isRTL ? 0 : 3,
                        borderRightWidth: isRTL ? 3 : 0,
                        borderColor: d.teal,
                      }}
                    >
                      <Text
                        style={[
                          styles.rMeta,
                          { color: d.teal, textAlign: align, marginBottom: 2 },
                        ]}
                      >
                        {t("rvTeamReply")}
                      </Text>
                      <Text
                        style={[
                          styles.rBody,
                          { color: d.ink, textAlign: align, marginTop: 0 },
                        ]}
                      >
                        {r.adminReply.text}
                      </Text>
                    </View>
                  )}
                </View>
              ))
            )}
          </Card>
          {loadingMore ? (
            <ActivityIndicator style={{ marginVertical: 16 }} color={d.teal} />
          ) : moreError ? (
            <View style={{ alignItems: "center", marginTop: 12 }}>
              <Text
                style={{
                  ...textStyle("label", "regular"),
                  color: d.text2,
                  textAlign: "center",
                }}
              >
                {t("couldntLoadMoreReviews")}
              </Text>
              <SmallButton
                label={t("retryLabel")}
                variant="outline"
                ink
                style={{ marginTop: 8 }}
                onPress={loadMore}
              />
            </View>
          ) : null}
        </KeyboardFormView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  summary: { padding: 16, alignItems: "center" },
  avg: {
    fontFamily: F.monoSemi,
    fontSize: 48,
    lineHeight: 56,
    letterSpacing: 2,
  },
  countText: { ...textStyle("body"), marginTop: 4 },
  distN: { width: 12, ...textStyle("label", "regular", "mono") },
  bar: { flex: 1, height: 6, borderRadius: 3, overflow: "hidden" },
  cardTitle: { ...textStyle("h3") },
  textarea: {
    minHeight: 118,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    ...inputStyle("bodyLarge", "regular"),
    lineHeight: 22,
  },
  postBtn: {
    height: 54,
    borderRadius: BUTTON_RADIUS,
    paddingHorizontal: 26,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 16,
  },
  review: { padding: 16 },
  rName: { ...textStyle("bodyLarge", "semibold") },
  rMeta: { ...textStyle("label", "regular"), marginTop: 1 },
  rScore: { ...textStyle("body", "semibold", "mono") },
  rBody: { ...textStyle("bodyLarge", "regular"), marginTop: 12 },
});
