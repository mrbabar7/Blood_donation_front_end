import React, { useCallback, useEffect, useState } from "react";
import RequireAuth from "../src/components/RequireAuth";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  Image,
  RefreshControl,
  StyleSheet,
} from "react-native";
import { useRouter } from "expo-router";
import {
  Card,
  DetailHeader,
  SmallButton,
  StatusPill,
  LargeButton,
  Divider,
} from "../src/components/DesignKit";
import Skeleton from "../src/components/Skeleton";
import { directoryApi, OrgType } from "../src/api/directory";
import { orgTypeMeta } from "../src/constants/orgTypeMeta";
import { useLanguage } from "../src/context/LanguageContext";
import { useAlert } from "../src/context/AlertContext";
import { useDesign } from "../src/theme/redesign";
import { textStyle } from "../src/theme/typography";
import { useOrgText } from "../src/i18n/organizationTranslations";
import Icon from "../src/components/Icon";

const types: OrgType[] = ["hospitals", "ambulances", "bloodbanks"];

type Row = {
  _id: string;
  name: string;
  address: string;
  isVerified?: boolean;
  isSuspended?: boolean;
  // Blood banks only (F2): listed with the old form, so hidden until registered again.
  isLegacy?: boolean;
  image?: string;
  orgType?: string;
  type: OrgType;
  raw: any;
};

function MyDirectoriesScreen() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const { t: ot } = useOrgText();
  const alert = useAlert();
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const rowDir = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const orgLabel = (row: Row): string =>
    ({
      bloodbanks: t("orgTypeBloodbanks"),
      hospitals: t("orgTypeHospitals"),
      ambulances: t("orgTypeAmbulances"),
    })[row.type];

  const load = useCallback(async () => {
    const results = await Promise.all(
      types.map((ty) =>
        directoryApi
          .mine(ty)
          .then((res) =>
            (res.data.data ?? []).map(
              (x: any) => ({ ...x, type: ty, raw: x }) as Row,
            ),
          )
          .catch(() => []),
      ),
    );
    setRows(results.flat());
  }, []);

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  // Back arrow always lands on the Directories main screen (pops to it when it
  // is already in the stack, otherwise navigates to it).
  const goDirectories = () =>
    typeof (router as any).dismissTo === "function"
      ? (router as any).dismissTo("/directories")
      : router.replace("/directories");

  const edit = (row: Row) => {
    router.push({
      pathname: "/register-organization",
      params: {
        editType: row.type,
        editId: row._id,
        entry: JSON.stringify(row.raw),
      },
    });
  };

  const remove = (row: Row) => {
    alert(
      t("deleteListingTitle"),
      t("deleteListingBodyTemplate").replace("{name}", row.name),
      [
        { text: t("cancel"), style: "cancel" },
        {
          text: t("delete"),
          style: "destructive",
          onPress: async () => {
            try {
              await directoryApi.remove(row.type, row._id);
              setRows((prev) => prev.filter((r) => r._id !== row._id));
            } catch {
              alert(t("couldntDelete"), t("pleaseTryAgain"));
            }
          },
        },
      ],
    );
  };

  const hasBank = rows.some((row) => row.type === "bloodbanks");

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("myListingsTitle")} onBack={goDirectories} />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <Text style={[styles.intro, { color: d.text2, textAlign: align }]}>
          {t("myListingsDesc")}
        </Text>

        {loading ? (
          [0, 1, 2].map((i) => (
            <Card
              key={i}
              style={[
                styles.card,
                { flexDirection: rowDir, alignItems: "center" },
              ]}
            >
              <Skeleton
                width={56}
                height={56}
                radius={12}
                style={isRTL ? { marginLeft: 14 } : { marginRight: 14 }}
              />
              <View style={{ flex: 1 }}>
                <Skeleton width="55%" height={14} style={{ marginBottom: 8 }} />
                <Skeleton width="80%" height={11} style={{ marginBottom: 8 }} />
                <Skeleton width={90} height={22} />
              </View>
            </Card>
          ))
        ) : rows.length === 0 ? (
          <Card style={styles.empty}>
            <View
              style={[
                styles.emptyIcon,
                {
                  backgroundColor: d.tealTint,
                  borderColor: d.dark ? d.border : "#D3E8E6",
                },
              ]}
            >
              <Icon symbol="storefront" size={34} tone="active" />
            </View>
            <Text style={[styles.emptyTitle, { color: d.ink }]}>
              {t("noListingsYet")}
            </Text>
            <Text style={[styles.emptyDesc, { color: d.text2 }]}>
              {t("noListingsDesc")}
            </Text>
            <LargeButton
              label={t("registerOrgCta")}
              icon={<Icon symbol="add" size="medium" tone="white" />}
              onPress={() => router.push("/register-organization")}
              style={{ alignSelf: "stretch", marginTop: 20 }}
            />
          </Card>
        ) : (
          <>
            {/* Verified blood banks are run from Other Services (reservations, stock, team). */}
            {hasBank && (
              <Pressable
                onPress={() => router.push("/organization")}
                accessibilityRole="button"
                style={({ pressed }) => ({
                  opacity: pressed ? 0.9 : 1,
                  marginBottom: 12,
                })}
              >
                <Card style={[styles.linkRow, { flexDirection: rowDir }]}>
                  <View
                    style={[
                      styles.linkTile,
                      {
                        backgroundColor: d.redTint,
                        borderColor: d.dark ? d.red + "55" : "#F6DAD7",
                      },
                    ]}
                  >
                    <Icon symbol="bloodtype" size="medium" color={d.red} />
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.linkLabel,
                      { color: d.ink, textAlign: align },
                      isRTL ? { marginRight: 12 } : { marginLeft: 12 },
                    ]}
                  >
                    {t("reservationsTitle")}
                  </Text>
                  <View
                    style={isRTL ? { transform: [{ scaleX: -1 }] } : undefined}
                  >
                    <Icon
                      symbol="chevronRight"
                      size="medium"
                      tone="secondary"
                    />
                  </View>
                </Card>
              </Pressable>
            )}

            {rows.map((row) => {
              const meta = orgTypeMeta[row.type];
              const legacyBank = row.type === "bloodbanks" && row.isLegacy === true;
              const reviewedBank = row.type === "bloodbanks" && row.isLegacy === false;
              return (
                <Card
                  key={`${row.type}-${row._id}`}
                  style={[styles.card, { padding: 0, overflow: "hidden" }]}
                >
                  <View style={[styles.cardTop, { flexDirection: rowDir }]}>
                    {row.image ? (
                      <Image source={{ uri: row.image }} style={styles.logo} />
                    ) : (
                      <View
                        style={[
                          styles.logo,
                          {
                            backgroundColor: meta.color + "1A",
                            alignItems: "center",
                            justifyContent: "center",
                          },
                        ]}
                      >
                        <Icon
                          name={meta.icon}
                          size="medium"
                          color={meta.color}
                        />
                      </View>
                    )}
                    <View
                      style={[
                        { flex: 1 },
                        isRTL ? { marginRight: 14 } : { marginLeft: 14 },
                      ]}
                    >
                      <Text
                        numberOfLines={2}
                        style={[
                          styles.name,
                          { color: d.ink, textAlign: align },
                        ]}
                      >
                        {row.name}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.meta,
                          { color: d.text2, textAlign: align },
                        ]}
                      >
                        {[orgLabel(row), row.orgType]
                          .filter(Boolean)
                          .join(" · ")}
                      </Text>
                      {!!row.address && (
                        <View
                          style={{
                            flexDirection: rowDir,
                            alignItems: "center",
                            marginTop: 4,
                          }}
                        >
                          <Icon
                            symbol="locationOn"
                            size={15}
                            tone="secondary"
                          />
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.address,
                              { color: d.muted, textAlign: align },
                              isRTL ? { marginRight: 4 } : { marginLeft: 4 },
                            ]}
                          >
                            {row.address}
                          </Text>
                        </View>
                      )}
                      <View style={{ flexDirection: rowDir, marginTop: 10 }}>
                        {legacyBank ? (
                          <StatusPill kind="warn" icon="visibilityOff" label={ot("legacyHidden")} />
                        ) : reviewedBank && row.isSuspended ? (
                          <StatusPill kind="warn" icon="warning" label={ot("orgStatusSuspended")} />
                        ) : (
                          <StatusPill
                            kind={row.isVerified ? "ok" : "warn"}
                            icon={row.isVerified ? "verified" : "schedule"}
                            label={
                              row.isVerified
                                ? t("listingVerified")
                                : t("listingPending")
                            }
                          />
                        )}
                      </View>
                      {legacyBank && (
                        <Text style={[styles.meta, { color: d.text2, textAlign: align, marginTop: 8 }]}>
                          {ot("legacyBody")}
                        </Text>
                      )}
                    </View>
                  </View>
                  <Divider />
                  {reviewedBank ? (
                    <View style={[styles.actions, { flexDirection: rowDir }]}>
                      <SmallButton
                        label={ot("manageInServices")}
                        variant="outline"
                        ink
                        flex
                        onPress={() => router.push("/organization")}
                        height={40}
                      />
                    </View>
                  ) : (
                  <View style={[styles.actions, { flexDirection: rowDir }]}>
                    {legacyBank && (
                      <SmallButton
                        label={ot("registerAgain")}
                        variant="primary"
                        flex
                        onPress={() => router.push("/organization")}
                        height={40}
                        style={isRTL ? { marginLeft: 10 } : { marginRight: 10 }}
                      />
                    )}
                    <SmallButton
                      label={t("editLabel")}
                      icon="editPencil"
                      variant="outline"
                      ink
                      flex
                      onPress={() => edit(row)}
                      height={40}
                      style={isRTL ? { marginLeft: 10 } : { marginRight: 10 }}
                    />
                    <SmallButton
                      label={t("delete")}
                      variant="dangerOutline"
                      flex
                      onPress={() => remove(row)}
                      height={40}
                    />
                  </View>
                  )}
                </Card>
              );
            })}

            <LargeButton
              label={t("registerOrgCta")}
              variant="outline"
              icon={<Icon symbol="add" size="medium" tone="primary" />}
              onPress={() => router.push("/register-organization")}
              style={{ marginTop: 4 }}
            />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 100 },
  intro: {
    ...textStyle("body"),
    marginBottom: 16,
  },
  card: { marginBottom: 12, padding: 14 },
  cardTop: { padding: 14, alignItems: "flex-start" },
  logo: { width: 56, height: 56, borderRadius: 16 },
  name: { ...textStyle("bodyLarge", "semibold") },
  meta: { ...textStyle("label", "regular"), marginTop: 1 },
  address: { flex: 1, ...textStyle("label", "regular") },
  actions: { padding: 12 },
  linkRow: { alignItems: "center", paddingHorizontal: 14, paddingVertical: 12 },
  linkTile: {
    width: 40,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  linkLabel: { flex: 1, ...textStyle("bodyLarge", "semibold") },
  empty: { alignItems: "center", paddingHorizontal: 20, paddingVertical: 32 },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: {
    ...textStyle("h3"),
    marginBottom: 6,
    textAlign: "center",
  },
  emptyDesc: {
    ...textStyle("body"),
    textAlign: "center",
  },
});

// Authenticated-only route: signed-out visitors are redirected, never shown it.
export default function MyDirectories() {
  return (
    <RequireAuth redirectTo="/login">
      <MyDirectoriesScreen />
    </RequireAuth>
  );
}
