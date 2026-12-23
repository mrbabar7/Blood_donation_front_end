// import React, { useEffect, useState } from "react";
// import { View, Text, Pressable, ScrollView } from "react-native";
// import { useRouter } from "expo-router";
// import DeleteAccountModal from "../src/components/DeleteAccountModal";
// import ScreenLoader from "../src/components/ScreenLoader";
// import { AuthHeader } from "../src/components/AuthKit";
// import {
//   Card,
//   Divider,
//   SectionLabel,
//   SmallButton,
//   Toggle,
// } from "../src/components/DesignKit";
// import { donorApi } from "../src/api/donor";
// import { userApi } from "../src/api/user";
// import { apiError } from "../src/api/client";
// import { useAuth } from "../src/context/AuthContext";
// import { useLanguage } from "../src/context/LanguageContext";
// import { useAlert } from "../src/context/AlertContext";
// import { useDesign } from "../src/theme/redesign";
// import { textStyle } from "../src/theme/typography";
// import GradientTile from "../src/components/GradientTile";
// import Icon from "../src/components/Icon";

// type Visibility = "nearby" | "city" | "hidden";

// export default function PrivacyData() {
//   const d = useDesign();
//   const { t, isRTL } = useLanguage();
//   const alert = useAlert();
//   const router = useRouter();
//   const { signOut } = useAuth();
//   const [visibility, setVisibility] = useState<Visibility>("nearby");
//   const [exactDistance, setExactDistance] = useState(true);
//   const [blockedCount, setBlockedCount] = useState(0);
//   const [isDonor, setIsDonor] = useState(false);
//   const [loading, setLoading] = useState(true);
//   const [deleting, setDeleting] = useState(false);
//   const [deleteModalVisible, setDeleteModalVisible] = useState(false);
//   const align = isRTL ? "right" : "left";
//   const rowDir = isRTL ? "row-reverse" : "row";

//   useEffect(() => {
//     Promise.all([
//       donorApi
//         .checkStatus()
//         .then((res) => {
//           if (!res.data.registered) return;
//           setIsDonor(true);
//           const donor = res.data.donor;
//           const scope: Visibility =
//             donor.appearsInPublicSearch === false
//               ? "hidden"
//               : donor.visibilityScope === "nearby"
//                 ? "nearby"
//                 : donor.visibilityScope === "hidden"
//                   ? "hidden"
//                   : "city";
//           setVisibility(scope);
//           setExactDistance(donor.showExactDistance !== false);
//         })
//         .catch(() => {}),
//       userApi
//         .listBlocked()
//         .then((res) => setBlockedCount(res.data.count ?? 0))
//         .catch(() => {}),
//     ]).finally(() => setLoading(false));
//   }, []);

//   const pickVisibility = async (next: Visibility) => {
//     if (next === visibility) return;
//     if (!isDonor) return alert(t("errorTitle"), t("registerAsDonorFirst"));
//     const prev = visibility;
//     setVisibility(next);
//     try {
//       await donorApi.updateProfile({
//         visibilityScope: next,
//         appearsInPublicSearch: next !== "hidden",
//       });
//     } catch (err: any) {
//       setVisibility(prev);
//       alert(t("couldntSave"), apiError(err).message);
//     }
//   };

//   const toggleExact = async (v: boolean) => {
//     if (!isDonor) return alert(t("errorTitle"), t("registerAsDonorFirst"));
//     setExactDistance(v);
//     try {
//       await donorApi.updateProfile({ showExactDistance: v });
//     } catch (err: any) {
//       setExactDistance(!v);
//       alert(t("couldntSave"), apiError(err).message);
//     }
//   };

//   const requestDataExport = () => {
//     alert(t("requestYourDataTitle"), t("requestYourDataBody"), [
//       { text: t("cancel"), style: "cancel" },
//       { text: t("goToContactUs"), onPress: () => router.push("/contact") },
//     ]);
//   };

//   const confirmDeleteAccount = async () => {
//     setDeleting(true);
//     try {
//       await donorApi.deleteAccount();
//       setDeleteModalVisible(false);
//       await signOut();
//       router.replace("/guest-home");
//     } catch (err: any) {
//       setDeleteModalVisible(false);
//       alert(t("couldntDeleteAccount"), apiError(err).message);
//     } finally {
//       setDeleting(false);
//     }
//   };

//   const header = (
//     <AuthHeader title={t("privacyAndData")} onBack={() => router.back()} />
//   );
//   if (loading) {
//     return (
//       <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
//         {header}
//         <ScreenLoader />
//       </View>
//     );
//   }

//   const options: { key: Visibility; title: string; desc: string }[] = [
//     { key: "nearby", title: t("privNearby"), desc: t("privNearbyDesc") },
//     { key: "city", title: t("privCity"), desc: t("privCityDesc") },
//     { key: "hidden", title: t("privHidden"), desc: t("privHiddenDesc") },
//   ];

//   return (
//     <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
//       {header}
//       <ScrollView
//         contentContainerStyle={{
//           paddingHorizontal: 17,
//           paddingTop: 15,
//           paddingBottom: 100,
//         }}
//       >
//         {/* WHO CAN SEE ME */}
//         <SectionLabel>{t("privSecWho")}</SectionLabel>
//         <Card style={{ marginTop: 5 }}>
//           <View style={{ padding: 15, paddingBottom: 12 }}>
//             <Text
//               style={{
//                 ...textStyle("body", "semibold"),
//                 color: d.ink,
//                 textAlign: align,
//               }}
//             >
//               {t("privVisibility")}
//             </Text>
//             <View style={{ marginTop: 6 }}>
//               {options.map((o) => {
//                 const on = visibility === o.key;
//                 return (
//                   <Pressable
//                     key={o.key}
//                     onPress={() => pickVisibility(o.key)}
//                     accessibilityRole="radio"
//                     accessibilityState={{ selected: on }}
//                     style={{
//                       flexDirection: rowDir,
//                       alignItems: "center",
//                       marginBottom: 7,
//                     }}
//                   >
//                     {on ? (
//                       <View
//                         style={[
//                           styles.radioOn,
//                           { borderColor: d.teal, backgroundColor: d.surface },
//                           isRTL
//                             ? { marginLeft: 13, marginRight: 3 }
//                             : { marginRight: 13, marginLeft: 3 },
//                         ]}
//                       />
//                     ) : (
//                       <View
//                         style={[
//                           styles.radioOff,
//                           { borderColor: d.dark ? d.border : "#C7CDD3" },
//                           isRTL ? { marginLeft: 10 } : { marginRight: 10 },
//                         ]}
//                       />
//                     )}
//                     <View style={{ flex: 1 }}>
//                       <Text
//                         style={{
//                           ...textStyle("body", "medium"),
//                           color: d.ink,
//                           textAlign: align,
//                         }}
//                       >
//                         {o.title}
//                       </Text>
//                       <Text
//                         style={{
//                           ...textStyle("bodySmall"),
//                           color: d.muted,
//                           textAlign: align,
//                         }}
//                       >
//                         {o.desc}
//                       </Text>
//                     </View>
//                   </Pressable>
//                 );
//               })}
//             </View>
//           </View>
//           <Divider />
//           <View style={[styles.row, { flexDirection: rowDir }]}>
//             <View
//               style={{ flex: 1, [isRTL ? "marginLeft" : "marginRight"]: 12 }}
//             >
//               <Text
//                 style={{
//                   ...textStyle("body", "semibold"),
//                   color: d.ink,
//                   textAlign: align,
//                 }}
//               >
//                 {t("privExactDistance")}
//               </Text>
//               <Text
//                 style={{
//                   ...textStyle("bodySmall"),
//                   color: d.muted,
//                   marginTop: 2,
//                   textAlign: align,
//                 }}
//               >
//                 {t("privExactDistanceDesc")}
//               </Text>
//             </View>
//             <Toggle value={exactDistance} onChange={toggleExact} />
//           </View>
//         </Card>

//         {/* YOUR DATA */}
//         <SectionLabel style={{ marginTop: 15 }}>
//           {t("privSecData")}
//         </SectionLabel>
//         <Card style={{ marginTop: 5 }}>
//           <Pressable
//             onPress={requestDataExport}
//             accessibilityRole="button"
//             style={[
//               styles.dataRow,
//               { flexDirection: rowDir, paddingVertical: 14 },
//             ]}
//           >
//             <GradientTile kind="teal" size={38}>
//               <Icon symbol="download" size="medium" color="#FFFFFF" />
//             </GradientTile>
//             <View style={{ flex: 1, marginHorizontal: 11 }}>
//               <Text
//                 style={{
//                   ...textStyle("body", "medium"),
//                   color: d.ink,
//                   textAlign: align,
//                 }}
//               >
//                 {t("privDownload")}
//               </Text>
//               <Text
//                 style={{
//                   ...textStyle("bodySmall"),
//                   color: d.muted,
//                   textAlign: align,
//                 }}
//               >
//                 {t("privDownloadDesc")}
//               </Text>
//             </View>
//             <View style={isRTL ? { transform: [{ scaleX: -1 }] } : undefined}>
//               <Icon symbol="chevronRight" size="small" tone="secondary" />
//             </View>
//           </Pressable>
//           <Divider />
//           <Pressable
//             onPress={() => router.push("/blocked-users")}
//             accessibilityRole="button"
//             style={[styles.dataRow, { flexDirection: rowDir, height: 48 }]}
//           >
//             <GradientTile kind="red" size={38}>
//               <Icon symbol="block" size="medium" color="#FFFFFF" />
//             </GradientTile>
//             <Text
//               style={{
//                 flex: 1,
//                 ...textStyle("body", "medium"),
//                 color: d.ink,
//                 marginHorizontal: 11,
//                 textAlign: align,
//               }}
//             >
//               {t("blockedUsersTitle")}
//             </Text>
//             <Text
//               style={{
//                 ...textStyle("label", "regular"),
//                 color: d.muted,
//                 marginHorizontal: 8,
//               }}
//             >
//               {blockedCount}
//             </Text>
//             <View style={isRTL ? { transform: [{ scaleX: -1 }] } : undefined}>
//               <Icon symbol="chevronRight" size="small" tone="secondary" />
//             </View>
//           </Pressable>
//           <Divider />
//           <View style={[styles.dataRow, { flexDirection: rowDir, height: 48 }]}>
//             <GradientTile kind="indigo" size={38}>
//               <Icon symbol="history" size="medium" color="#FFFFFF" />
//             </GradientTile>
//             <Text
//               style={{
//                 flex: 1,
//                 ...textStyle("body", "medium"),
//                 color: d.ink,
//                 marginHorizontal: 11,
//                 textAlign: align,
//               }}
//             >
//               {t("privLocationHistory")}
//             </Text>
//             <Text style={{ ...textStyle("label", "regular"), color: d.muted }}>
//               {t("privNotStored")}
//             </Text>
//           </View>
//         </Card>

//         {/* Info note (+ existing link to the full policy) */}
//         <Pressable
//           onPress={() => router.push("/legal/privacy")}
//           accessibilityRole="link"
//           accessibilityLabel={t("readPrivacyPolicy")}
//           style={[
//             styles.note,
//             {
//               flexDirection: rowDir,
//               backgroundColor: d.infoBg,
//               borderColor: d.infoBorder,
//             },
//           ]}
//         >
//           <Icon symbol="shield" size="small" color={d.infoIcon} />
//           <Text
//             style={{
//               flex: 1,
//               ...textStyle("label", "regular"),
//               color: d.infoText,
//               marginHorizontal: 10,
//               textAlign: align,
//             }}
//           >
//             {t("privNote")}
//           </Text>
//         </Pressable>

//         {/* Delete my account */}
//         <Card tone="danger" style={{ marginTop: 48, padding: 15 }}>
//           <Text
//             style={{
//               ...textStyle("body", "semibold"),
//               color: d.ink,
//               textAlign: align,
//             }}
//           >
//             {t("deleteMyAccount")}
//           </Text>
//           <Text
//             style={{
//               ...textStyle("label", "regular"),
//               color: d.text2,
//               marginTop: 8,
//               textAlign: align,
//             }}
//           >
//             {t("privDeleteBody")}
//           </Text>
//           <View
//             style={{
//               marginTop: 14,
//               alignItems: isRTL ? "flex-end" : "flex-start",
//             }}
//           >
//             <SmallButton
//               label={t("privStartDeletion")}
//               variant="dangerOutline"
//               height={36}
//               style={{ borderRadius: 10 }}
//               onPress={() => setDeleteModalVisible(true)}
//               disabled={deleting}
//             />
//           </View>
//         </Card>

//         <DeleteAccountModal
//           visible={deleteModalVisible}
//           loading={deleting}
//           onCancel={() => setDeleteModalVisible(false)}
//           onConfirm={confirmDeleteAccount}
//         />
//       </ScrollView>
//     </View>
//   );
// }

// const styles = {
//   radioOn: { width: 26, height: 26, borderRadius: 13, borderWidth: 6 },
//   radioOff: { width: 21, height: 21, borderRadius: 11, borderWidth: 1.5 },
//   row: {
//     alignItems: "center" as const,
//     minHeight: 65,
//     paddingVertical: 13,
//     paddingHorizontal: 15,
//   },
//   dataRow: { alignItems: "center" as const, paddingHorizontal: 15 },
//   note: {
//     alignItems: "flex-start" as const,
//     borderWidth: 1,
//     borderRadius: 11,
//     paddingVertical: 14,
//     paddingHorizontal: 14,
//     marginTop: 15,
//   },
// };

import React, { useEffect, useState } from "react";
import { View, Text, Pressable, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import DeleteAccountModal from "../src/components/DeleteAccountModal";
import { accountDeletionRefused } from "../src/utils/lifecycleListModel";
import ScreenLoader from "../src/components/ScreenLoader";
import { AuthHeader } from "../src/components/AuthKit";
import {
  Card,
  Divider,
  SectionLabel,
  SmallButton,
  Toggle,
} from "../src/components/DesignKit";
import { donorApi } from "../src/api/donor";
import { userApi } from "../src/api/user";
import { apiError } from "../src/api/client";
import { useAuth } from "../src/context/AuthContext";
import { useLanguage } from "../src/context/LanguageContext";
import { useAlert } from "../src/context/AlertContext";
import { useDesign } from "../src/theme/redesign";
import { textStyle } from "../src/theme/typography";
import Icon from "../src/components/Icon";

type Visibility = "nearby" | "city" | "hidden";

const VISIBILITY_META: Record<Visibility, { icon: string; accent: string }> = {
  nearby: { icon: "nearMe", accent: "#0D9488" },
  city: { icon: "locationCity", accent: "#4776C8" },
  hidden: { icon: "visibilityOff", accent: "#D34F5F" },
};

export default function PrivacyData() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  const { signOut } = useAuth();
  const [visibility, setVisibility] = useState<Visibility>("nearby");
  const [exactDistance, setExactDistance] = useState(true);
  const [blockedCount, setBlockedCount] = useState(0);
  const [isDonor, setIsDonor] = useState(false);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";

  useEffect(() => {
    Promise.all([
      donorApi
        .checkStatus()
        .then((res) => {
          if (!res.data.registered) return;
          setIsDonor(true);
          const donor = res.data.donor;
          const scope: Visibility =
            donor.appearsInPublicSearch === false
              ? "hidden"
              : donor.visibilityScope === "nearby"
                ? "nearby"
                : donor.visibilityScope === "hidden"
                  ? "hidden"
                  : "city";
          setVisibility(scope);
          setExactDistance(donor.showExactDistance !== false);
        })
        .catch(() => {}),
      userApi
        .listBlocked()
        .then((res) => setBlockedCount(res.data.count ?? 0))
        .catch(() => {}),
    ]).finally(() => setLoading(false));
  }, []);

  const pickVisibility = async (next: Visibility) => {
    if (next === visibility) return;
    if (!isDonor) return alert(t("errorTitle"), t("registerAsDonorFirst"));
    const previous = visibility;
    setVisibility(next);
    try {
      await donorApi.updateProfile({
        visibilityScope: next,
        appearsInPublicSearch: next !== "hidden",
      });
    } catch (err: any) {
      setVisibility(previous);
      alert(t("couldntSave"), apiError(err).message);
    }
  };

  const toggleExact = async (value: boolean) => {
    if (!isDonor) return alert(t("errorTitle"), t("registerAsDonorFirst"));
    const previous = exactDistance;
    setExactDistance(value);
    try {
      await donorApi.updateProfile({ showExactDistance: value });
    } catch (err: any) {
      setExactDistance(previous);
      alert(t("couldntSave"), apiError(err).message);
    }
  };

  const requestDataExport = () =>
    alert(t("requestYourDataTitle"), t("requestYourDataBody"), [
      { text: t("cancel"), style: "cancel" },
      { text: t("goToContactUs"), onPress: () => router.push("/contact") },
    ]);

  const confirmDeleteAccount = async () => {
    setDeleting(true);
    try {
      await donorApi.deleteAccount();
      setDeleteModalVisible(false);
      await signOut();
      router.replace("/guest-home");
    } catch (err: any) {
      setDeleteModalVisible(false);
      // New Request Lifecycle (RL-51, K.4): refused while committed, with the
      // owner's wording from the server and a link to that request.
      const refused = accountDeletionRefused(err);
      if (refused) {
        alert(t("couldntDeleteAccount"), refused.message || t("lc2DeleteCommitted"), [
          { text: t("cancel"), style: "cancel" },
          ...(refused.cardId
            ? [{ text: t("lc2OpenRequest"), onPress: () => router.push({ pathname: "/lifecycle/card/[cardId]", params: { cardId: refused.cardId as string } } as any) }]
            : []),
        ]);
        return;
      }
      alert(t("couldntDeleteAccount"), apiError(err).message);
    } finally {
      setDeleting(false);
    }
  };

  const header = (
    <AuthHeader title={t("privacyAndData")} onBack={() => router.back()} />
  );
  if (loading)
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        {header}
        <ScreenLoader />
      </View>
    );

  const options: { key: Visibility; title: string; desc: string }[] = [
    { key: "nearby", title: t("privNearby"), desc: t("privNearbyDesc") },
    { key: "city", title: t("privCity"), desc: t("privCityDesc") },
    { key: "hidden", title: t("privHidden"), desc: t("privHiddenDesc") },
  ];

  const chevron = () => (
    <View
      style={[
        styles.chevronWrap,
        { backgroundColor: d.canvasAlt },
        isRTL ? { transform: [{ scaleX: -1 }] } : undefined,
      ]}
    >
      <Icon symbol="chevronRight" size="small" tone="secondary" />
    </View>
  );

  const dataAction = (
    icon: string,
    tint: string,
    title: string,
    description: string,
    onPress: () => void,
    trailing?: React.ReactNode,
  ) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.actionRow,
        {
          flexDirection: rowDir,
          backgroundColor: pressed ? d.canvasAlt : "transparent",
        },
      ]}
    >
      <View
        style={[
          styles.actionIcon,
          { backgroundColor: `${tint}16`, borderColor: `${tint}30` },
        ]}
      >
        <Icon symbol={icon} size="medium" color={tint} />
      </View>
      <View style={{ flex: 1, marginHorizontal: 12 }}>
        <Text
          style={{
            ...textStyle("body", "semibold"),
            color: d.ink,
            textAlign: align,
          }}
        >
          {title}
        </Text>
        <Text
          style={{
            ...textStyle("caption"),
            color: d.muted,
            marginTop: 3,
            textAlign: align,
          }}
        >
          {description}
        </Text>
      </View>
      {trailing ?? chevron()}
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      {header}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 17,
          paddingTop: 14,
          paddingBottom: 108,
        }}
      >
        <View
          style={[
            styles.hero,
            {
              backgroundColor: d.surface,
              borderColor: d.borderSoft,
              flexDirection: rowDir,
            },
          ]}
        >
          <View style={[styles.heroIcon, { backgroundColor: "#FCEBEC" }]}>
            <Icon symbol="shield" size="large" color="#C62835" />
          </View>
          <View style={{ flex: 1 }}>
            <Text
              style={{
                ...textStyle("body", "bold"),
                color: d.ink,
                textAlign: align,
              }}
            >
              {t("privacyAndData")}
            </Text>
            <Text
              style={{
                ...textStyle("bodySmall"),
                color: d.muted,
                marginTop: 5,
                lineHeight: 19,
                textAlign: align,
              }}
            >
              {t("privNote")}
            </Text>
          </View>
        </View>

        <View style={styles.sectionHeading}>
          <View style={[styles.sectionIcon, { backgroundColor: "#E8F5F3" }]}>
            <Icon symbol="visibility" size="small" color="#0D9488" />
          </View>
          <SectionLabel>{t("privSecWho")}</SectionLabel>
        </View>
        <Card style={{ marginTop: 5, padding: 14 }}>
          <Text
            style={{
              ...textStyle("body", "bold"),
              color: d.ink,
              textAlign: align,
            }}
          >
            {t("privVisibility")}
          </Text>
          <Text
            style={{
              ...textStyle("caption"),
              color: d.muted,
              marginTop: 4,
              marginBottom: 13,
              textAlign: align,
            }}
          >
            {t("privSecWho")}
          </Text>
          <View style={{ gap: 9 }}>
            {options.map((option) => {
              const selected = visibility === option.key;
              const meta = VISIBILITY_META[option.key];
              return (
                <Pressable
                  key={option.key}
                  onPress={() => pickVisibility(option.key)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  style={[
                    styles.visibilityOption,
                    {
                      flexDirection: rowDir,
                      backgroundColor: selected
                        ? `${meta.accent}0D`
                        : d.canvasAlt,
                      borderColor: selected ? meta.accent : d.borderSoft,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.visibilityIcon,
                      { backgroundColor: `${meta.accent}18` },
                    ]}
                  >
                    <Icon
                      symbol={meta.icon}
                      size="medium"
                      color={meta.accent}
                    />
                  </View>
                  <View style={{ flex: 1, marginHorizontal: 11 }}>
                    <Text
                      style={{
                        ...textStyle("body", "semibold"),
                        color: d.ink,
                        textAlign: align,
                      }}
                    >
                      {option.title}
                    </Text>
                    <Text
                      style={{
                        ...textStyle("caption"),
                        color: d.muted,
                        marginTop: 3,
                        lineHeight: 17,
                        textAlign: align,
                      }}
                    >
                      {option.desc}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.radio,
                      {
                        borderColor: selected ? meta.accent : d.border,
                        backgroundColor: selected ? meta.accent : "transparent",
                      },
                    ]}
                  >
                    {selected ? (
                      <Icon symbol="check" size="small" color="#FFFFFF" />
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
          <Divider />
          <View style={[styles.distanceRow, { flexDirection: rowDir }]}>
            <View style={[styles.distanceIcon, { backgroundColor: "#EEF2FF" }]}>
              <Icon symbol="myLocation" size="medium" color="#5869B8" />
            </View>
            <View style={{ flex: 1, marginHorizontal: 11 }}>
              <Text
                style={{
                  ...textStyle("body", "semibold"),
                  color: d.ink,
                  textAlign: align,
                }}
              >
                {t("privExactDistance")}
              </Text>
              <Text
                style={{
                  ...textStyle("caption"),
                  color: d.muted,
                  marginTop: 3,
                  lineHeight: 17,
                  textAlign: align,
                }}
              >
                {t("privExactDistanceDesc")}
              </Text>
            </View>
            <Toggle value={exactDistance} onChange={toggleExact} />
          </View>
        </Card>

        <View style={[styles.sectionHeading, { marginTop: 22 }]}>
          <View style={[styles.sectionIcon, { backgroundColor: "#EEF2FF" }]}>
            <Icon symbol="database" size="small" color="#5869B8" />
          </View>
          <SectionLabel>{t("privSecData")}</SectionLabel>
        </View>
        <Card style={{ marginTop: 5, overflow: "hidden" }}>
          {dataAction(
            "download",
            "#0D9488",
            t("privDownload"),
            t("privDownloadDesc"),
            requestDataExport,
          )}
          <Divider />
          {dataAction(
            "block",
            "#D34F5F",
            t("blockedUsersTitle"),
            t("blockedUsersTitle"),
            () => router.push("/blocked-users"),
            <View style={[styles.countPill, { backgroundColor: d.canvasAlt }]}>
              <Text
                style={{
                  ...textStyle("label", "bold"),
                  color: d.ink,
                  fontVariant: ["tabular-nums"],
                }}
              >
                {blockedCount}
              </Text>
              {chevron()}
            </View>,
          )}
          <Divider />
          {dataAction(
            "history",
            "#6676C8",
            t("privLocationHistory"),
            t("privNotStored"),
            () => {},
            <View style={styles.statusPill}>
              <View style={styles.statusDot} />
              <Text
                style={{ ...textStyle("caption", "medium"), color: "#39836F" }}
              >
                {t("privNotStored")}
              </Text>
            </View>,
          )}
        </Card>

        <Pressable
          onPress={() => router.push("/legal/privacy")}
          accessibilityRole="link"
          accessibilityLabel={t("readPrivacyPolicy")}
          style={({ pressed }) => [
            styles.policyCard,
            {
              flexDirection: rowDir,
              backgroundColor: pressed ? d.infoBg : d.surface,
              borderColor: d.infoBorder,
            },
          ]}
        >
          <View style={[styles.policyIcon, { backgroundColor: d.infoBg }]}>
            <Icon symbol="shield" size="medium" color={d.infoIcon} />
          </View>
          <Text
            style={{
              flex: 1,
              ...textStyle("bodySmall", "medium"),
              color: d.infoText,
              marginHorizontal: 11,
              lineHeight: 19,
              textAlign: align,
            }}
          >
            {t("readPrivacyPolicy")}
          </Text>
          {chevron()}
        </Pressable>

        <View style={[styles.sectionHeading, { marginTop: 23 }]}>
          <View style={[styles.sectionIcon, { backgroundColor: "#FCEBEC" }]}>
            <Icon symbol="deleteForever" size="small" color="#C43D4B" />
          </View>
          <SectionLabel>{t("deleteMyAccount")}</SectionLabel>
        </View>
        <Card tone="danger" style={{ marginTop: 5, padding: 16 }}>
          <View style={{ flexDirection: rowDir, alignItems: "center" }}>
            <View style={styles.dangerIcon}>
              <Icon symbol="deleteForever" size="large" color="#C43D4B" />
            </View>
            <View style={{ flex: 1, marginHorizontal: 11 }}>
              <Text
                style={{
                  ...textStyle("body", "bold"),
                  color: d.ink,
                  textAlign: align,
                }}
              >
                {t("deleteMyAccount")}
              </Text>
              <Text
                style={{
                  ...textStyle("caption"),
                  color: d.muted,
                  marginTop: 3,
                  textAlign: align,
                }}
              >
                {t("privStartDeletion")}
              </Text>
            </View>
          </View>
          <Text
            style={{
              ...textStyle("bodySmall"),
              color: d.text2,
              marginTop: 13,
              lineHeight: 20,
              textAlign: align,
            }}
          >
            {t("privDeleteBody")}
          </Text>
          <View
            style={{
              marginTop: 16,
              alignItems: isRTL ? "flex-end" : "flex-start",
            }}
          >
            <SmallButton
              label={t("privStartDeletion")}
              variant="dangerOutline"
              height={40}
              style={{ borderRadius: 11, paddingHorizontal: 15 }}
              onPress={() => setDeleteModalVisible(true)}
              disabled={deleting}
            />
          </View>
        </Card>

        <DeleteAccountModal
          visible={deleteModalVisible}
          loading={deleting}
          onCancel={() => setDeleteModalVisible(false)}
          onConfirm={confirmDeleteAccount}
        />
      </ScrollView>
    </View>
  );
}

const styles = {
  hero: {
    alignItems: "center" as const,
    borderWidth: 1,
    borderRadius: 20,
    padding: 16,
    gap: 13,
    marginBottom: 19,
  },
  heroIcon: {
    width: 48,
    height: 48,
    borderRadius: 15,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  sectionHeading: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 9,
    marginBottom: 1,
  },
  sectionIcon: {
    width: 27,
    height: 27,
    borderRadius: 9,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  visibilityOption: {
    alignItems: "center" as const,
    borderWidth: 1.2,
    borderRadius: 15,
    paddingVertical: 11,
    paddingHorizontal: 11,
    minHeight: 76,
  },
  visibilityIcon: {
    width: 39,
    height: 39,
    borderRadius: 12,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  radio: {
    width: 23,
    height: 23,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  distanceRow: { alignItems: "center" as const, paddingTop: 14, minHeight: 72 },
  distanceIcon: {
    width: 39,
    height: 39,
    borderRadius: 12,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  actionRow: {
    alignItems: "center" as const,
    paddingHorizontal: 14,
    paddingVertical: 14,
    minHeight: 76,
  },
  actionIcon: {
    width: 43,
    height: 43,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  chevronWrap: {
    width: 27,
    height: 27,
    borderRadius: 9,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  countPill: {
    alignItems: "center" as const,
    borderRadius: 10,
    paddingVertical: 5,
    paddingHorizontal: 7,
    gap: 3,
    flexDirection: "row" as const,
  },
  statusPill: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 6,
    backgroundColor: "#EAF5F0",
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 9,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#39836F",
  },
  policyCard: {
    alignItems: "center" as const,
    borderWidth: 1,
    borderRadius: 15,
    padding: 13,
    marginTop: 16,
  },
  policyIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  dangerIcon: {
    width: 45,
    height: 45,
    borderRadius: 14,
    backgroundColor: "#FCEBEC",
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
};
