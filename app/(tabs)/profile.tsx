// import React, { useCallback, useEffect, useState } from "react";
// import { View, Text, Pressable, ScrollView } from "react-native";
// import { useRouter } from "expo-router";
// import { useFocusRefresh } from "../../src/hooks/useFocusRefresh";
// import * as Location from "expo-location";
// import { useAppTheme } from "../../src/theme/ThemeContext";
// import { typography, BUTTON_RADIUS } from "../../src/theme/tokens";
// import Card from "../../src/components/Card";
// import { useDesign } from "../../src/theme/redesign";
// import { MaterialSymbolName } from "../../src/theme/materialSymbolPaths";
// import {
//   Card as DCard,
//   FormField,
//   SectionLabel as DSectionLabel,
//   HomeHeader,
// } from "../../src/components/DesignKit";
// import GradientTile from "../../src/components/GradientTile";
// import { LinearGradient } from "expo-linear-gradient";
// import { StyleSheet } from "react-native";
// import { addressApi } from "../../src/api/address";
// import Button from "../../src/components/Button";
// import Input from "../../src/components/Input";
// import { DetailHeader } from "../../src/components/DesignKit";
// import KeyboardFormView from "../../src/components/KeyboardFormView";
// import Dropdown from "../../src/components/Dropdown";
// import { useAuth } from "../../src/context/AuthContext";
// import { useRole } from "../../src/context/RoleContext";
// import { useLanguage } from "../../src/context/LanguageContext";
// import { useAlert } from "../../src/context/AlertContext";
// import LogoutOverlay from "../../src/components/LogoutOverlay";
// import { donorApi } from "../../src/api/donor";
// import DonorTypePicker, {
//   DonorTypeValue,
// } from "../../src/components/DonorTypePicker";
// import { authApi } from "../../src/api/auth";
// import { miscApi } from "../../src/api/misc";
// import { apiError } from "../../src/api/client";
// import {
//   pakistanLocations as fallbackLocations,
//   provinces as fallbackProvinces,
// } from "../../src/data/pakistanLocations";
// import { resolveAreaFromCoords } from "../../src/utils/geo";
// import { textStyle } from "../../src/theme/typography";
// import Icon from "../../src/components/Icon";
// import UserAvatar from "../../src/components/UserAvatar";

// // One row of the grouped profile menu (redesign screen 24): 20px icon, 14px
// // Medium label, optional right-aligned value, chevron; 1px divider between rows.
// function MenuRow({
//   icon,
//   iconColor,
//   label,
//   value,
//   onPress,
//   isRTL,
//   last,
// }: {
//   icon: MaterialSymbolName;
//   iconColor?: string;
//   label: string;
//   value?: string;
//   onPress: () => void;
//   isRTL: boolean;
//   last?: boolean;
// }) {
//   const d = useDesign();
//   return (
//     <Pressable
//       onPress={onPress}
//       accessibilityRole="button"
//       style={{
//         flexDirection: isRTL ? "row-reverse" : "row",
//         alignItems: "center",
//         height: 62,
//         paddingHorizontal: 14,
//         borderBottomWidth: last ? 0 : 1,
//         borderBottomColor: d.divider,
//       }}
//     >
//       <GradientTile
//         kind={
//           iconColor === d.red
//             ? "red"
//             : iconColor === d.amber
//               ? "amber"
//               : iconColor === d.indigo
//                 ? "indigo"
//                 : "teal"
//         }
//         size={40}
//       >
//         <Icon symbol={icon} size="medium" color="#FFFFFF" />
//       </GradientTile>
//       <Text
//         style={{
//           flex: 1,
//           ...textStyle("body", "medium"),
//           color: d.ink,
//           marginHorizontal: 12,
//           textAlign: isRTL ? "right" : "left",
//         }}
//       >
//         {label}
//       </Text>
//       {value ? (
//         <Text
//           style={{
//             ...textStyle("label", "regular"),
//             color: d.muted,
//             marginHorizontal: 8,
//           }}
//           numberOfLines={1}
//         >
//           {value}
//         </Text>
//       ) : null}
//       <View style={isRTL ? { transform: [{ scaleX: -1 }] } : undefined}>
//         <Icon symbol="chevronRight" size="small" tone="secondary" />
//       </View>
//     </Pressable>
//   );
// }

// // Named group: mono section label + bordered card of rows.
// function MenuGroup({
//   label,
//   rows,
//   isRTL,
//   style,
// }: {
//   label: string;
//   rows: any[];
//   isRTL: boolean;
//   style?: any;
// }) {
//   const router = useRouter();
//   return (
//     <View style={style}>
//       <DSectionLabel>{label}</DSectionLabel>
//       <DCard style={{ marginTop: 5, overflow: "hidden" }}>
//         {rows.map((row, i) => (
//           <MenuRow
//             key={row.label}
//             icon={row.icon}
//             iconColor={row.color}
//             label={row.label}
//             value={row.value}
//             onPress={() => router.push(row.to)}
//             isRTL={isRTL}
//             last={i === rows.length - 1}
//           />
//         ))}
//       </DCard>
//     </View>
//   );
// }

// export default function Profile() {
//   const { theme } = useAppTheme();
//   const d = useDesign();
//   const { user, signOut } = useAuth();
//   const { role, setRole } = useRole();
//   const { language, t, isRTL } = useLanguage();
//   const alert = useAlert();
//   const router = useRouter();

//   // `role` (RoleContext) is the ACTIVE MODE; `registered` is whether this
//   // account has a donor profile. They are independent: a registered donor can
//   // be in seeker mode. Donor UI below needs BOTH (mode === donor, plus the
//   // registered state it depends on) — never just one of them.
//   const isDonorMode = role === "donor";
//   const [registered, setRegistered] = useState<boolean | null>(null);
//   const [addressCount, setAddressCount] = useState<number | null>(null);
//   // Just reads the `donor` object the /donors/status endpoint already
//   // returns alongside `registered` (see checkDonorProfileRegister.js) — no
//   // new request. Used only for the read-only "Verified O+ donor" identity
//   // line on this screen.
//   const [donorSummary, setDonorSummary] = useState<{
//     bloodType?: string;
//   } | null>(null);
//   const [form, setForm] = useState({
//     fullName: user?.name ?? "",
//     age: "",
//     gender: "",
//     bloodType: "",
//     mobileNumber: "",
//     province: "",
//     district: "",
//   });
//   // Voluntary (فی سبیل اللہ) vs Compensation (معاوضہ / سفری خرچ) — see components/DonorTypePicker.
//   const [donorKind, setDonorKind] = useState<DonorTypeValue>({
//     donorType: "VOLUNTARY",
//     compensationRange: null,
//   });
//   const [locations, setLocations] =
//     useState<Record<string, string[]>>(fallbackLocations);
//   const [provinceList, setProvinceList] = useState<string[]>(fallbackProvinces);

//   // The region lists only feed the donor-registration form, which exists for an unregistered
//   // user. Everyone else (registered donors, plain seekers) never needs them, so they are not
//   // requested at all. getRegions() is itself cached/shared across screens.
//   useEffect(() => {
//     if (registered !== false) return;
//     miscApi
//       .getRegions()
//       .then((res) => {
//         const regions = res.data.regions ?? [];
//         if (regions.length > 0) {
//           setLocations(
//             Object.fromEntries(regions.map((r: any) => [r.province, r.cities])),
//           );
//           setProvinceList(regions.map((r: any) => r.province));
//         }
//       })
//       .catch(() => {
//         // Backend has no regions seeded yet, or is unreachable — bundled fallback list stays in place.
//       });
//   }, [registered]);
//   const [coords, setCoords] = useState<{
//     latitude: number;
//     longitude: number;
//   } | null>(null);
//   const [locating, setLocating] = useState(false);
//   const [saving, setSaving] = useState(false);
//   const [loggingOut, setLoggingOut] = useState(false);
//   // Tracks whether the last captured GPS fix was successfully matched to one
//   // of our known province/city values, purely to decide which confirmation
//   // message to show — the fields themselves stay editable either way.
//   const [areaAutoFilled, setAreaAutoFilled] = useState(false);

//   // Tab screens in expo-router stay mounted in the background when you
//   // switch tabs, so a plain useEffect never re-ran after deleting (or
//   // completing) the donor profile on the Edit Profile screen and navigating
//   // back here — this kept showing the stale registered/not-registered state
//   // (same staleness bug already fixed this way on DonorDashboard/Requests).
//   // useFocusEffect re-checks status every time this tab gains focus.
//   // useFocusRefresh re-checks status when this tab gains focus - but only when it can matter
//   // (last good load older than 10 s, or any mutation / request event since, e.g. the donor
//   // profile or an address was just edited or deleted on a pushed screen).
//   const loadProfileData = useCallback(
//     async (
//       { fresh }: { fresh: boolean } = { fresh: false },
//     ): Promise<boolean> => {
//       // Independent requests, already side by side; each reports its own failure.
//       const [status, addresses] = await Promise.allSettled([
//         donorApi.checkStatus({ fresh }),
//         addressApi.list(),
//       ]);
//       let ok = true;
//       if (status.status === "fulfilled") {
//         setRegistered(status.value.data.registered);
//         setDonorSummary(status.value.data.donor ?? null);
//       } else {
//         setRegistered(false);
//         ok = false;
//       }
//       if (addresses.status === "fulfilled") {
//         const r = addresses.value;
//         setAddressCount(r.data.count ?? r.data.data?.length ?? 0);
//       } else {
//         setAddressCount(null);
//         ok = false;
//       }
//       return ok;
//     },
//     [],
//   );
//   useFocusRefresh(loadProfileData);

//   const registerDonor = async () => {
//     const ageNum = Number(form.age);
//     if (!form.fullName.trim())
//       return alert(t("missingNameTitle"), t("fillFullName"));
//     if (!form.age || Number.isNaN(ageNum) || ageNum < 18 || ageNum > 65) {
//       return alert(t("checkYourAgeTitle"), t("validAge18to65"));
//     }
//     if (!form.gender)
//       return alert(t("missingGenderTitle"), t("selectYourGender"));
//     if (!form.bloodType)
//       return alert(t("missingBloodGroupTitle"), t("selectYourBloodGroup"));
//     if (!form.mobileNumber.trim())
//       return alert(t("missingPhoneTitle"), t("enterMobileNumber"));
//     if (!form.province || !form.district)
//       return alert(t("missingLocationTitle"), t("selectProvinceCity"));

//     setSaving(true);
//     try {
//       await donorApi.register({
//         fullName: form.fullName.trim(),
//         age: ageNum,
//         gender: form.gender,
//         bloodType: form.bloodType,
//         mobileNumber: form.mobileNumber.trim(),
//         province: form.province,
//         district: form.district,
//         location: coords ?? undefined,
//         donorType: donorKind.donorType,
//         compensationRange:
//           donorKind.donorType === "COMPENSATION"
//             ? donorKind.compensationRange
//             : null,
//       });
//       // Flip the UI right away (form -> donor actions), then pull the saved
//       // donor summary so the identity header is current too. Other screens
//       // (dashboard, drawer, donor card) re-read /donors/status on focus/open.
//       setRegistered(true);
//       donorApi
//         .checkStatus()
//         .then((res) => setDonorSummary(res.data.donor ?? null))
//         .catch(() => {});
//       alert(t("successTitle"), t("donorProfileLiveBody"));
//     } catch (err: any) {
//       // apiError now surfaces the backend's real underlying error (e.g. a
//       // Mongoose validation message), not just a generic "Error registering
//       // donor" wrapper — see src/api/client.ts for why that mattered here.
//       alert(t("couldntSave"), apiError(err).message);
//     } finally {
//       setSaving(false);
//     }
//   };

//   // Previously this only captured lat/lng — province and district (both
//   // required by the Donor model) were left completely empty, so a donor who
//   // used live location instead of the manual dropdowns would fail the
//   // "missing location" check below, or reach the backend with no province/
//   // district at all. Now the GPS fix is reverse-geocoded into one of our
//   // known province/city values (same resolveAreaFromCoords helper the
//   // seeker-side "search near me" flow already relies on) and the dropdowns
//   // are auto-filled from it, so live location alone is enough to register.
//   const captureLocation = async () => {
//     setLocating(true);
//     try {
//       const { status } = await Location.requestForegroundPermissionsAsync();
//       if (status !== "granted") {
//         alert(t("permissionNeededTitle"), t("locationAccessDistanceDesc"));
//         return;
//       }
//       const pos = await Promise.race([
//         Location.getCurrentPositionAsync({
//           accuracy: Location.Accuracy.Balanced,
//         }),
//         new Promise<never>((_, reject) =>
//           setTimeout(
//             () =>
//               reject(
//                 new Error(
//                   "Location request timed out. Move to an open area and try again.",
//                 ),
//               ),
//             12000,
//           ),
//         ),
//       ]);
//       const newCoords = {
//         latitude: pos.coords.latitude,
//         longitude: pos.coords.longitude,
//       };
//       setCoords(newCoords);

//       const area = await resolveAreaFromCoords(
//         newCoords.latitude,
//         newCoords.longitude,
//         provinceList,
//         locations,
//       );
//       if (area.province) {
//         // A fresh capture reflects the user's actual, current position, so it
//         // overwrites whatever was picked manually before — not just fills blanks.
//         setForm((prev) => ({
//           ...prev,
//           province: area.province as string,
//           district: area.city ?? "",
//         }));
//         setAreaAutoFilled(true);
//       } else {
//         // Best-effort only: the OS geocoder didn't return anything we could
//         // match to our province/city list. Coords are still saved (and still
//         // useful for real-distance search), the user just needs to pick the
//         // dropdowns themselves this time.
//         setAreaAutoFilled(false);
//         alert(t("couldntDetectAreaTitle"), t("couldntDetectAreaBody"));
//       }
//     } catch (err: any) {
//       alert(t("couldntGetLocation"), apiError(err).message);
//     } finally {
//       setLocating(false);
//     }
//   };

//   const logout = async () => {
//     // Blocks the whole screen behind LogoutOverlay for the duration of this
//     // call (see that component for why) so a stray tap can't navigate away
//     // or trigger another action while the session is only half torn down.
//     if (loggingOut) return;
//     setLoggingOut(true);
//     try {
//       try {
//         await authApi.logOut();
//       } catch {}
//       await signOut();
//       await setRole(null);
//       router.replace("/guest-home");
//     } finally {
//       // Only resets if we're still on this screen — a successful logout
//       // has already navigated away by the time this runs, and leaving the
//       // overlay's true state alone during that transition avoids a
//       // flash of the profile screen becoming interactive again mid-navigation.
//       setLoggingOut(false);
//     }
//   };

//   const roleRowDir = isRTL ? "row-reverse" : "row";

//   return (
//     <KeyboardFormView
//       style={{ flex: 1, backgroundColor: d.canvasAlt }}
//       contentContainerStyle={{ paddingBottom: 40 }}
//     >
//       {/* Identity header (white band): avatar tile, name, email, verified pill, edit */}
//       {/* <HomeHeader compact /> */}
//       <DetailHeader
//         title={t("tabProfile")}
//         menu={true}
//         // onBack={goBack}
//         // right={headerRight}
//       />
//       <View style={{ paddingHorizontal: 17, paddingTop: 8 }}>
//         <DCard style={{ padding: 16 }}>
//           <View style={{ flexDirection: roleRowDir, alignItems: "flex-start" }}>
//             <UserAvatar
//               user={user}
//               size={56}
//               radius={28}
//               fontSize={20}
//               backgroundColor={d.dark ? "#8FE3CB" : "#BFEBE0"}
//               textColor={d.dark ? "#06402F" : d.ink}
//             />
//             <View
//               style={[
//                 { flex: 1 },
//                 isRTL ? { marginRight: 14 } : { marginLeft: 14 },
//               ]}
//             >
//               <Text
//                 style={{
//                   ...textStyle("h3"),
//                   color: d.ink,
//                   textAlign: isRTL ? "right" : "left",
//                 }}
//                 numberOfLines={1}
//               >
//                 {user?.name ?? t("yourProfile")}
//               </Text>
//               <Text
//                 style={{
//                   ...textStyle("bodySmall"),
//                   color: d.muted,
//                   textAlign: isRTL ? "right" : "left",
//                 }}
//                 numberOfLines={1}
//               >
//                 {user?.email}
//               </Text>
//               {isDonorMode && registered && donorSummary?.bloodType ? (
//                 <View
//                   style={{
//                     flexDirection: roleRowDir,
//                     alignItems: "center",
//                     marginTop: 4,
//                     alignSelf: isRTL ? "flex-end" : "flex-start",
//                   }}
//                 >
//                   <Icon symbol="verified" size={14} color={d.okIcon} />
//                   <Text
//                     style={{
//                       ...textStyle("bodySmall", "semibold"),
//                       color: d.okText,
//                       marginHorizontal: 5,
//                     }}
//                   >
//                     {t("verifiedDonorBadgeTemplate").replace(
//                       "{group}",
//                       donorSummary.bloodType,
//                     )}
//                   </Text>
//                 </View>
//               ) : null}
//             </View>
//             <Pressable
//               onPress={() => router.push("/account-settings")}
//               hitSlop={12}
//               accessibilityRole="button"
//               accessibilityLabel={t("accountSettingsMenu")}
//               style={{ padding: 4 }}
//             >
//               <Icon symbol="editPencil" size="medium" tone="secondary" />
//             </Pressable>
//           </View>

//           <DSectionLabel style={{ marginTop: 16 }}>
//             {t("activeRoleLabel")}
//           </DSectionLabel>
//           <View
//             style={{
//               marginTop: 5,
//               height: 52,
//               borderRadius: 16,
//               padding: 4,
//               borderWidth: 1,
//               borderColor: d.border,
//               backgroundColor: d.dark ? d.surface : d.segment,
//               flexDirection: roleRowDir,
//             }}
//           >
//             {(
//               [
//                 {
//                   key: "donor",
//                   label: t("donorLabel"),
//                   icon: "volunteerActivismBold",
//                 },
//                 { key: "seeker", label: t("seekerLabel"), icon: "searchBold" },
//               ] as const
//             ).map((o) => {
//               const on = role === o.key;
//               return (
//                 <Pressable
//                   key={o.key}
//                   onPress={() => setRole(o.key)}
//                   accessibilityRole="button"
//                   accessibilityState={{ selected: on }}
//                   style={{
//                     flex: 1,
//                     borderRadius: BUTTON_RADIUS,
//                     overflow: "hidden",
//                     backgroundColor: on ? d.buttonBottom : "transparent",
//                     flexDirection: roleRowDir,
//                     alignItems: "center",
//                     justifyContent: "center",
//                   }}
//                 >
//                   {on && (
//                     <LinearGradient
//                       pointerEvents="none"
//                       colors={[d.buttonTop, d.buttonBottom]}
//                       start={{ x: 0, y: 0 }}
//                       end={{ x: 0, y: 1 }}
//                       style={StyleSheet.absoluteFill}
//                     />
//                   )}
//                   <Icon
//                     symbol={o.icon}
//                     size="small"
//                     color={on ? "#FFFFFF" : d.muted}
//                   />
//                   <Text
//                     style={{
//                       ...textStyle("body", "semibold"),
//                       color: on ? "#FFFFFF" : d.text2,
//                       marginHorizontal: 7,
//                     }}
//                   >
//                     {o.label}
//                   </Text>
//                 </Pressable>
//               );
//             })}
//           </View>
//         </DCard>
//       </View>

//       <View style={{ paddingHorizontal: 17, paddingTop: 16 }}>
//         {isDonorMode && registered === false && (
//           // Donor registration — layout measured from the redesign PDF, screen
//           // 24b "Donor Registration inline on profile". Same fields, same
//           // validation and the same registerDonor() as before.
//           <View style={{ marginBottom: 16 }}>
//             <View style={{ marginBottom: 12 }}>
//               <Text
//                 style={{
//                   ...textStyle("bodyLarge", "semibold"),
//                   color: d.ink,
//                   textAlign: isRTL ? "right" : "left",
//                 }}
//               >
//                 {t("becomeDonorTitle")}
//               </Text>
//               <Text
//                 style={{
//                   ...textStyle("bodySmall"),
//                   color: d.muted,
//                   textAlign: isRTL ? "right" : "left",
//                 }}
//               >
//                 {t("regUnder2Min")}
//               </Text>
//             </View>

//             <DCard style={{ padding: 15 }}>
//               <DSectionLabel>{t("regAboutYou")}</DSectionLabel>
//               <View style={{ marginTop: 10 }}>
//                 <FormField
//                   label={t("fullNameLabel")}
//                   value={form.fullName}
//                   onChangeText={(v) => setForm((f) => ({ ...f, fullName: v }))}
//                 />
//               </View>
//               <View style={{ flexDirection: roleRowDir, marginTop: 12 }}>
//                 <View
//                   style={{ flex: 1, [isRTL ? "marginLeft" : "marginRight"]: 9 }}
//                 >
//                   <FormField
//                     label={t("ageLabel")}
//                     value={form.age}
//                     onChangeText={(v) =>
//                       setForm((f) => ({ ...f, age: v.replace(/\D/g, "") }))
//                     }
//                     keyboardType="number-pad"
//                     maxLength={2}
//                   />
//                   <Text
//                     style={{
//                       ...textStyle("bodySmall"),
//                       color: d.muted,
//                       marginTop: 5,
//                       textAlign: isRTL ? "right" : "left",
//                     }}
//                   >
//                     {t("regAgeHint")}
//                   </Text>
//                 </View>
//                 <View style={{ flex: 1 }}>
//                   <Dropdown
//                     label={t("genderLabel")}
//                     value={form.gender || null}
//                     options={[
//                       t("maleLabel"),
//                       t("femaleLabel"),
//                       t("otherLabel"),
//                     ]}
//                     onSelect={(v) => setForm((f) => ({ ...f, gender: v }))}
//                   />
//                 </View>
//               </View>

//               <Text
//                 style={{
//                   ...textStyle("label", "semibold"),
//                   color: d.ink,
//                   marginTop: 14,
//                   marginBottom: 8,
//                   textAlign: isRTL ? "right" : "left",
//                 }}
//               >
//                 {t("bloodGroupLabel2")}
//               </Text>
//               <ScrollView
//                 horizontal
//                 showsHorizontalScrollIndicator={false}
//                 contentContainerStyle={{ flexDirection: roleRowDir }}
//               >
//                 {["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map((g) => {
//                   const on = form.bloodType === g;
//                   return (
//                     <Pressable
//                       key={g}
//                       onPress={() => setForm((f) => ({ ...f, bloodType: g }))}
//                       accessibilityRole="radio"
//                       accessibilityState={{ selected: on }}
//                       style={{
//                         width: 58,
//                         height: 46,
//                         borderRadius: BUTTON_RADIUS,
//                         borderWidth: 1,
//                         borderColor: on ? d.buttonBottom : d.border,
//                         backgroundColor: on ? d.buttonBottom : d.surface,
//                         alignItems: "center",
//                         justifyContent: "center",
//                         [isRTL ? "marginLeft" : "marginRight"]: 8,
//                       }}
//                     >
//                       <Text
//                         style={{
//                           ...textStyle("body", "semibold", "mono"),
//                           color: on ? "#FFFFFF" : d.ink,
//                         }}
//                       >
//                         {g.replace("-", "−")}
//                       </Text>
//                     </Pressable>
//                   );
//                 })}
//               </ScrollView>
//               <Text
//                 style={{
//                   ...textStyle("bodySmall"),
//                   color: d.muted,
//                   marginTop: 8,
//                   textAlign: isRTL ? "right" : "left",
//                 }}
//               >
//                 {t("regScrollGroups")}
//               </Text>

//               <View style={{ marginTop: 14 }}>
//                 <FormField
//                   label={t("mobileNumberLabel")}
//                   prefix={
//                     form.mobileNumber.startsWith("+") &&
//                     !form.mobileNumber.startsWith("+92")
//                       ? undefined
//                       : "+92"
//                   }
//                   value={form.mobileNumber.replace(/^\+92\s?/, "")}
//                   onChangeText={(v) =>
//                     setForm((f) => ({
//                       ...f,
//                       mobileNumber:
//                         v.startsWith("+") && !v.startsWith("+92")
//                           ? v
//                           : `+92 ${v.replace(/^\+92\s?/, "")}`,
//                     }))
//                   }
//                   keyboardType="phone-pad"
//                   placeholder="300 1234567"
//                 />
//               </View>
//             </DCard>

//             <DCard style={{ padding: 15, marginTop: 15 }}>
//               <DSectionLabel>{t("regWhereDonate")}</DSectionLabel>
//               {coords ? (
//                 <View
//                   style={{
//                     marginTop: 10,
//                     flexDirection: roleRowDir,
//                     alignItems: "center",
//                     backgroundColor: d.tealTint,
//                     borderColor: d.teal,
//                     borderWidth: 1,
//                     borderRadius: 10,
//                     padding: 11,
//                   }}
//                 >
//                   <Icon symbol="locationOn" size="small" tone="active" />
//                   <View
//                     style={[
//                       { flex: 1 },
//                       isRTL ? { marginRight: 10 } : { marginLeft: 10 },
//                     ]}
//                   >
//                     <Text
//                       style={{
//                         ...textStyle("label", "semibold"),
//                         color: d.teal,
//                         textAlign: isRTL ? "right" : "left",
//                       }}
//                     >
//                       {areaAutoFilled
//                         ? t("areaAutoFilledFromLocation")
//                         : t("locationCapturedTapRefresh")}
//                     </Text>
//                   </View>
//                   <Pressable
//                     onPress={captureLocation}
//                     disabled={locating}
//                     hitSlop={8}
//                   >
//                     <Text
//                       style={{
//                         ...textStyle("bodySmall", "semibold"),
//                         color: d.teal,
//                       }}
//                     >
//                       {t("recaptureLocation")}
//                     </Text>
//                   </Pressable>
//                 </View>
//               ) : (
//                 <Pressable
//                   onPress={captureLocation}
//                   disabled={locating}
//                   accessibilityRole="button"
//                   style={{
//                     marginTop: 10,
//                     height: 52,
//                     borderRadius: 14,
//                     borderWidth: 1,
//                     borderColor: d.teal,
//                     backgroundColor: d.tealTint,
//                     flexDirection: "row",
//                     alignItems: "center",
//                     justifyContent: "center",
//                     opacity: locating ? 0.6 : 1,
//                   }}
//                 >
//                   <Icon symbol="locationOn" size="small" tone="active" />
//                   <Text
//                     style={{
//                       ...textStyle("body", "semibold"),
//                       color: d.teal,
//                       marginLeft: 9,
//                     }}
//                   >
//                     {locating ? t("gettingLocation") : t("regUseLocation")}
//                   </Text>
//                 </Pressable>
//               )}
//               <View style={{ flexDirection: roleRowDir, marginTop: 14 }}>
//                 <View
//                   style={{ flex: 1, [isRTL ? "marginLeft" : "marginRight"]: 9 }}
//                 >
//                   <Dropdown
//                     label={t("provinceLabel")}
//                     value={form.province || null}
//                     options={provinceList}
//                     onSelect={(v) => {
//                       setAreaAutoFilled(false);
//                       setForm((f) => ({ ...f, province: v, district: "" }));
//                     }}
//                   />
//                 </View>
//                 <View style={{ flex: 1 }}>
//                   <Dropdown
//                     label={t("districtCityLabel")}
//                     value={form.district || null}
//                     options={
//                       form.province ? (locations[form.province] ?? []) : []
//                     }
//                     onSelect={(v) => {
//                       setAreaAutoFilled(false);
//                       setForm((f) => ({ ...f, district: v }));
//                     }}
//                     disabled={!form.province}
//                   />
//                 </View>
//               </View>
//             </DCard>

//             <DCard style={{ padding: 15, marginTop: 15 }}>
//               <DonorTypePicker value={donorKind} onChange={setDonorKind} />
//             </DCard>

//             <View
//               style={{
//                 flexDirection: roleRowDir,
//                 alignItems: "flex-start",
//                 backgroundColor: d.infoBg,
//                 borderColor: d.infoBorder,
//                 borderWidth: 1,
//                 borderRadius: 11,
//                 padding: 14,
//                 marginTop: 15,
//               }}
//             >
//               <Icon symbol="lock" size="small" color={d.infoIcon} />
//               <Text
//                 style={{
//                   flex: 1,
//                   ...textStyle("label", "regular"),
//                   color: d.infoText,
//                   marginHorizontal: 10,
//                   textAlign: isRTL ? "right" : "left",
//                 }}
//               >
//                 {t("regNumberHidden")}
//               </Text>
//             </View>

//             <Pressable
//               onPress={registerDonor}
//               disabled={saving}
//               accessibilityRole="button"
//               style={({ pressed }) => ({
//                 marginTop: 15,
//                 height: 56,
//                 borderRadius: BUTTON_RADIUS,
//                 backgroundColor: d.buttonBottom,
//                 alignItems: "center",
//                 justifyContent: "center",
//                 opacity: saving ? 0.6 : pressed ? 0.9 : 1,
//               })}
//             >
//               <Text
//                 style={{
//                   ...textStyle("bodyLarge", "semibold"),
//                   color: "#FFFFFF",
//                 }}
//               >
//                 {t("regSaveJoin")}
//               </Text>
//             </Pressable>
//           </View>
//         )}

//         <MenuGroup
//           isRTL={isRTL}
//           label={t("identitySectionLabel")}
//           rows={[
//             // Donor-only controls: donor mode AND a registered donor profile.
//             // Seeker mode (registered or not) and unregistered donor mode never
//             // see them; general account rows below always stay.
//             ...(isDonorMode && registered === true
//               ? [
//                   {
//                     icon: "badge",
//                     color: d.red,
//                     label: t("digitalDonorCard"),
//                     to: "/donor-card",
//                   },
//                   {
//                     icon: "editNote",
//                     color: d.red,
//                     label: t("editDonorProfile"),
//                     to: "/edit-profile",
//                   },
//                 ]
//               : []),
//             {
//               icon: "g_F14D",
//               color: d.red,
//               label: t("manageAddressesLabel"),
//               to: "/manage-addresses",
//               value: addressCount
//                 ? t("savedCountTemplate").replace("{n}", String(addressCount))
//                 : undefined,
//             },
//           ]}
//         />
//         <MenuGroup
//           isRTL={isRTL}
//           style={{ marginTop: 15 }}
//           label={t("communitySectionLabel")}
//           rows={[
//             {
//               icon: "groups",
//               color: d.red,
//               label: t("ourHeroes"),
//               to: "/heroes",
//             },
//             {
//               icon: "g_EFB5",
//               color: d.red,
//               label: t("reviewsRatings"),
//               to: "/reviews",
//             },
//             {
//               icon: "apartment",
//               color: d.red,
//               label: t("directoriesLabel"),
//               to: "/directories",
//             },
//             {
//               icon: "storefront",
//               color: d.red,
//               label: t("registerYourOrg"),
//               to: "/register-organization",
//             },
//           ]}
//         />
//         <MenuGroup
//           isRTL={isRTL}
//           style={{ marginTop: 15 }}
//           label={t("accountSectionLabel")}
//           rows={[
//             {
//               icon: "settings",
//               color: d.red,
//               label: t("accountSettingsMenu"),
//               to: "/account-settings",
//             },
//             {
//               icon: "notifications",
//               color: d.red,
//               label: t("notificationPrefsMenu"),
//               to: "/notification-preferences",
//             },
//             {
//               icon: "help",
//               color: d.red,
//               label:
//                 language === "ur" ? "کال الرٹس سیٹ اپ" : "Call alerts setup",
//               to: "/call-alerts-setup",
//             },
//             {
//               icon: "shield",
//               color: d.red,
//               label: t("privacyDataMenu"),
//               to: "/privacy-data",
//             },
//             {
//               icon: "language",
//               color: d.red,
//               label: t("languageMenuPrefix"),
//               value: language === "ur" ? "اردو" : "English",
//               to: "/language",
//             },
//           ]}
//         />
//         <MenuGroup
//           isRTL={isRTL}
//           style={{ marginTop: 15 }}
//           label={t("supportLegalSectionLabel")}
//           rows={[
//             {
//               icon: "help",
//               color: d.red,
//               label: t("helpCenterMenu"),
//               to: "/help-center",
//             },
//             { icon: "info", color: d.red, label: t("aboutRow"), to: "/about" },
//           ]}
//         />

//         {/* Destructive action lives in its own block, well clear of the
//             menu rows above — never adjacent to a Save/confirm action. */}
//         <Pressable
//           onPress={logout}
//           disabled={loggingOut}
//           accessibilityRole="button"
//           style={({ pressed }) => ({
//             marginTop: 15,
//             height: 51,
//             borderRadius: 12,
//             borderWidth: 1,
//             borderColor: d.dark ? d.red + "66" : "#F1CFCB",
//             backgroundColor: d.surface,
//             flexDirection: roleRowDir,
//             alignItems: "center",
//             justifyContent: "center",
//             opacity: loggingOut ? 0.6 : pressed ? 0.9 : 1,
//           })}
//         >
//           <Icon symbol="logoutBold" size="small" color={d.red} />
//           <Text
//             style={{
//               ...textStyle("button"),
//               color: d.red,
//               marginHorizontal: 9,
//             }}
//           >
//             {t("logOut")}
//           </Text>
//         </Pressable>
//       </View>
//       <LogoutOverlay visible={loggingOut} />
//     </KeyboardFormView>
//   );
// }

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  Animated,
  Easing,
} from "react-native";
import { useRouter } from "expo-router";
import { useFocusRefresh } from "../../src/hooks/useFocusRefresh";
import * as Location from "expo-location";
import { useAppTheme } from "../../src/theme/ThemeContext";
import { typography, BUTTON_RADIUS } from "../../src/theme/tokens";
import Card from "../../src/components/Card";
import { useDesign } from "../../src/theme/redesign";
import { MaterialSymbolName } from "../../src/theme/materialSymbolPaths";
import {
  Card as DCard,
  FormField,
  SectionLabel as DSectionLabel,
  HomeHeader,
} from "../../src/components/DesignKit";
import GradientTile from "../../src/components/GradientTile";
import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet } from "react-native";
import { addressApi } from "../../src/api/address";
import Button from "../../src/components/Button";
import Input from "../../src/components/Input";
import { DetailHeader } from "../../src/components/DesignKit";
import KeyboardFormView from "../../src/components/KeyboardFormView";
import Dropdown from "../../src/components/Dropdown";
import { useAuth } from "../../src/context/AuthContext";
import { useRole } from "../../src/context/RoleContext";
import { useLanguage } from "../../src/context/LanguageContext";
import { useAlert } from "../../src/context/AlertContext";
import LogoutOverlay from "../../src/components/LogoutOverlay";
import { donorApi } from "../../src/api/donor";
import DonorTypePicker, {
  DonorTypeValue,
} from "../../src/components/DonorTypePicker";
import { authApi } from "../../src/api/auth";
import { miscApi } from "../../src/api/misc";
import { apiError } from "../../src/api/client";
import {
  pakistanLocations as fallbackLocations,
  provinces as fallbackProvinces,
} from "../../src/data/pakistanLocations";
import { resolveAreaFromCoords } from "../../src/utils/geo";
import { textStyle } from "../../src/theme/typography";
import Icon from "../../src/components/Icon";
import CoachMarks from "../../src/components/CoachMarks";
import { useCoachScroll } from "../../src/hooks/useCoachScroll";
import UserAvatar from "../../src/components/UserAvatar";
import { useOrgText } from "../../src/i18n/organizationTranslations";
import { enterServicesMode } from "../../src/organizations/appMode";

// Premium entrance motion: each major section fades, lifts and settles into place.
function AnimatedEntrance({
  children,
  delay = 0,
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  style?: any;
}) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.spring(progress, {
      toValue: 1,
      delay,
      damping: 17,
      stiffness: 115,
      mass: 0.8,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [delay, progress]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [26, 0],
              }),
            },
            {
              scale: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [0.96, 1],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

function MenuRow({
  icon,
  iconColor,
  label,
  value,
  onPress,
  isRTL,
  last,
}: {
  icon: MaterialSymbolName;
  iconColor?: string;
  label: string;
  value?: string;
  onPress: () => void;
  isRTL: boolean;
  last?: boolean;
}) {
  const d = useDesign();
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      accessibilityRole="button"
      style={{
        flexDirection: isRTL ? "row-reverse" : "row",
        alignItems: "center",
        minHeight: 72,
        paddingVertical: 10,
        paddingHorizontal: 13,
        marginBottom: last ? 0 : 7,
        borderRadius: 17,
        backgroundColor: pressed ? d.canvasAlt : d.surface,
        borderWidth: 1,
        borderColor: pressed ? d.teal : d.borderSoft,
        transform: [{ scale: pressed ? 0.985 : 1 }],
      }}
    >
      <LinearGradient
        colors={
          iconColor === d.red
            ? ["#FF777D", "#C91F35"]
            : iconColor === d.amber
              ? ["#FFC76B", "#E28B22"]
              : iconColor === d.indigo
                ? ["#8B9BFF", "#5364D9"]
                : ["#61D8C0", "#159B83"]
        }
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          width: 46,
          height: 46,
          borderRadius: 15,
          alignItems: "center",
          justifyContent: "center",
          shadowColor: iconColor ?? "#C91F35",
          shadowOpacity: 0.22,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 4 },
          elevation: 3,
        }}
      >
        <Icon symbol={icon} size="medium" color="#FFFFFF" />
      </LinearGradient>
      <View style={{ flex: 1, marginHorizontal: 13 }}>
        <Text
          style={{
            ...textStyle("body", "semibold"),
            color: d.ink,
            textAlign: isRTL ? "right" : "left",
          }}
          numberOfLines={1}
        >
          {label}
        </Text>
        {value ? (
          <Text
            style={{
              ...textStyle("bodySmall"),
              color: d.muted,
              marginTop: 3,
              textAlign: isRTL ? "right" : "left",
            }}
            numberOfLines={1}
          >
            {value}
          </Text>
        ) : null}
      </View>
      <View
        style={{
          width: 30,
          height: 30,
          borderRadius: 10,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: d.canvasAlt,
          transform: isRTL ? [{ scaleX: -1 }] : undefined,
        }}
      >
        <Icon symbol="chevronRight" size="small" tone="secondary" />
      </View>
    </Pressable>
  );
}

function MenuGroup({
  label,
  rows,
  isRTL,
  style,
  delay = 0,
}: {
  label: string;
  rows: any[];
  isRTL: boolean;
  style?: any;
  delay?: number;
}) {
  const router = useRouter();
  const d = useDesign();
  return (
    <AnimatedEntrance delay={delay} style={style}>
      <View style={{ marginBottom: 10 }}>
        <View
          style={{
            flexDirection: isRTL ? "row-reverse" : "row",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 15,
            paddingHorizontal: 3,
          }}
        >
          <View
            style={{
              flexDirection: isRTL ? "row-reverse" : "row",
              alignItems: "center",
            }}
          >
            <LinearGradient
              colors={["#FF737C", "#C91F35"]}
              style={{
                width: 5,
                height: 22,
                borderRadius: 4,
                marginHorizontal: 8,
              }}
            />
            <Text style={{ ...textStyle("bodyLarge", "bold"), color: d.ink }}>
              {label}
            </Text>
          </View>
          <Text
            style={{ ...textStyle("bodySmall", "semibold"), color: d.muted }}
          >
            {String(rows.length).padStart(2, "0")}
          </Text>
        </View>
        <View
          style={{
            padding: 8,
            borderRadius: 23,
            backgroundColor: d.dark ? d.surface : "#F0F2F6",
            borderWidth: 1,
            borderColor: d.borderSoft,
          }}
        >
          {rows.map((row, i) => (
            <MenuRow
              key={row.label}
              icon={row.icon}
              iconColor={row.color}
              label={row.label}
              value={row.value}
              onPress={() => (row.onPress ? row.onPress() : router.push(row.to))}
              isRTL={isRTL}
              last={i === rows.length - 1}
            />
          ))}
        </View>
      </View>
    </AnimatedEntrance>
  );
}

export default function Profile() {
  const modeCoachRef = useRef<View>(null);
  const addressCoachRef = useRef<View>(null);
  const accountCoachRef = useRef<View>(null);
  const helpCoachRef = useRef<View>(null);
  const coachScroll = useCoachScroll();
  const { theme } = useAppTheme();
  const d = useDesign();
  const { user, signOut } = useAuth();
  const { role, setRole } = useRole();
  const { language, t, isRTL } = useLanguage();
  const { t: orgT } = useOrgText();
  const alert = useAlert();
  const router = useRouter();

  // `role` (RoleContext) is the ACTIVE MODE; `registered` is whether this
  // account has a donor profile. They are independent: a registered donor can
  // be in seeker mode. Donor UI below needs BOTH (mode === donor, plus the
  // registered state it depends on) — never just one of them.
  const isDonorMode = role === "donor";
  const [registered, setRegistered] = useState<boolean | null>(null);
  const [addressCount, setAddressCount] = useState<number | null>(null);
  // Just reads the `donor` object the /donors/status endpoint already
  // returns alongside `registered` (see checkDonorProfileRegister.js) — no
  // new request. Used only for the read-only "Verified O+ donor" identity
  // line on this screen.
  const [donorSummary, setDonorSummary] = useState<{
    bloodType?: string;
  } | null>(null);
  const [form, setForm] = useState({
    fullName: user?.name ?? "",
    age: "",
    gender: "",
    bloodType: "",
    mobileNumber: "",
    province: "",
    district: "",
  });
  // Voluntary (فی سبیل اللہ) vs Compensation (معاوضہ / سفری خرچ) — see components/DonorTypePicker.
  const [donorKind, setDonorKind] = useState<DonorTypeValue>({
    donorType: "VOLUNTARY",
    compensationRange: null,
  });
  const [locations, setLocations] =
    useState<Record<string, string[]>>(fallbackLocations);
  const [provinceList, setProvinceList] = useState<string[]>(fallbackProvinces);

  // The region lists only feed the donor-registration form, which exists for an unregistered
  // user. Everyone else (registered donors, plain seekers) never needs them, so they are not
  // requested at all. getRegions() is itself cached/shared across screens.
  useEffect(() => {
    if (registered !== false) return;
    miscApi
      .getRegions()
      .then((res) => {
        const regions = res.data.regions ?? [];
        if (regions.length > 0) {
          setLocations(
            Object.fromEntries(regions.map((r: any) => [r.province, r.cities])),
          );
          setProvinceList(regions.map((r: any) => r.province));
        }
      })
      .catch(() => {
        // Backend has no regions seeded yet, or is unreachable — bundled fallback list stays in place.
      });
  }, [registered]);
  const [coords, setCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  // Tracks whether the last captured GPS fix was successfully matched to one
  // of our known province/city values, purely to decide which confirmation
  // message to show — the fields themselves stay editable either way.
  const [areaAutoFilled, setAreaAutoFilled] = useState(false);

  // Tab screens in expo-router stay mounted in the background when you
  // switch tabs, so a plain useEffect never re-ran after deleting (or
  // completing) the donor profile on the Edit Profile screen and navigating
  // back here — this kept showing the stale registered/not-registered state
  // (same staleness bug already fixed this way on DonorDashboard/Requests).
  // useFocusEffect re-checks status every time this tab gains focus.
  // useFocusRefresh re-checks status when this tab gains focus - but only when it can matter
  // (last good load older than 10 s, or any mutation / request event since, e.g. the donor
  // profile or an address was just edited or deleted on a pushed screen).
  const loadProfileData = useCallback(
    async (
      { fresh }: { fresh: boolean } = { fresh: false },
    ): Promise<boolean> => {
      // Independent requests, already side by side; each reports its own failure.
      const [status, addresses] = await Promise.allSettled([
        donorApi.checkStatus({ fresh }),
        addressApi.list(),
      ]);
      let ok = true;
      if (status.status === "fulfilled") {
        setRegistered(status.value.data.registered);
        setDonorSummary(status.value.data.donor ?? null);
      } else {
        setRegistered(false);
        ok = false;
      }
      if (addresses.status === "fulfilled") {
        const r = addresses.value;
        setAddressCount(r.data.count ?? r.data.data?.length ?? 0);
      } else {
        setAddressCount(null);
        ok = false;
      }
      return ok;
    },
    [],
  );
  useFocusRefresh(loadProfileData);

  const registerDonor = async () => {
    const ageNum = Number(form.age);
    if (!form.fullName.trim())
      return alert(t("missingNameTitle"), t("fillFullName"));
    if (!form.age || Number.isNaN(ageNum) || ageNum < 18 || ageNum > 65) {
      return alert(t("checkYourAgeTitle"), t("validAge18to65"));
    }
    if (!form.gender)
      return alert(t("missingGenderTitle"), t("selectYourGender"));
    if (!form.bloodType)
      return alert(t("missingBloodGroupTitle"), t("selectYourBloodGroup"));
    if (!form.mobileNumber.trim())
      return alert(t("missingPhoneTitle"), t("enterMobileNumber"));
    if (!form.province || !form.district)
      return alert(t("missingLocationTitle"), t("selectProvinceCity"));

    setSaving(true);
    try {
      await donorApi.register({
        fullName: form.fullName.trim(),
        age: ageNum,
        gender: form.gender,
        bloodType: form.bloodType,
        mobileNumber: form.mobileNumber.trim(),
        province: form.province,
        district: form.district,
        location: coords ?? undefined,
        donorType: donorKind.donorType,
        compensationRange:
          donorKind.donorType === "COMPENSATION"
            ? donorKind.compensationRange
            : null,
      });
      // Flip the UI right away (form -> donor actions), then pull the saved
      // donor summary so the identity header is current too. Other screens
      // (dashboard, drawer, donor card) re-read /donors/status on focus/open.
      setRegistered(true);
      donorApi
        .checkStatus()
        .then((res) => setDonorSummary(res.data.donor ?? null))
        .catch(() => {});
      alert(t("successTitle"), t("donorProfileLiveBody"));
    } catch (err: any) {
      // apiError now surfaces the backend's real underlying error (e.g. a
      // Mongoose validation message), not just a generic "Error registering
      // donor" wrapper — see src/api/client.ts for why that mattered here.
      alert(t("couldntSave"), apiError(err).message);
    } finally {
      setSaving(false);
    }
  };

  // Previously this only captured lat/lng — province and district (both
  // required by the Donor model) were left completely empty, so a donor who
  // used live location instead of the manual dropdowns would fail the
  // "missing location" check below, or reach the backend with no province/
  // district at all. Now the GPS fix is reverse-geocoded into one of our
  // known province/city values (same resolveAreaFromCoords helper the
  // seeker-side "search near me" flow already relies on) and the dropdowns
  // are auto-filled from it, so live location alone is enough to register.
  const captureLocation = async () => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        alert(t("permissionNeededTitle"), t("locationAccessDistanceDesc"));
        return;
      }
      const pos = await Promise.race([
        Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        }),
        new Promise<never>((_, reject) =>
          setTimeout(
            () =>
              reject(
                new Error(
                  "Location request timed out. Move to an open area and try again.",
                ),
              ),
            12000,
          ),
        ),
      ]);
      const newCoords = {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      };
      setCoords(newCoords);

      const area = await resolveAreaFromCoords(
        newCoords.latitude,
        newCoords.longitude,
        provinceList,
        locations,
      );
      if (area.province) {
        // A fresh capture reflects the user's actual, current position, so it
        // overwrites whatever was picked manually before — not just fills blanks.
        setForm((prev) => ({
          ...prev,
          province: area.province as string,
          district: area.city ?? "",
        }));
        setAreaAutoFilled(true);
      } else {
        // Best-effort only: the OS geocoder didn't return anything we could
        // match to our province/city list. Coords are still saved (and still
        // useful for real-distance search), the user just needs to pick the
        // dropdowns themselves this time.
        setAreaAutoFilled(false);
        alert(t("couldntDetectAreaTitle"), t("couldntDetectAreaBody"));
      }
    } catch (err: any) {
      alert(t("couldntGetLocation"), apiError(err).message);
    } finally {
      setLocating(false);
    }
  };

  const logout = async () => {
    // Blocks the whole screen behind LogoutOverlay for the duration of this
    // call (see that component for why) so a stray tap can't navigate away
    // or trigger another action while the session is only half torn down.
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      try {
        await authApi.logOut();
      } catch {}
      await signOut();
      await setRole(null);
      router.replace("/guest-home");
    } finally {
      // Only resets if we're still on this screen — a successful logout
      // has already navigated away by the time this runs, and leaving the
      // overlay's true state alone during that transition avoids a
      // flash of the profile screen becoming interactive again mid-navigation.
      setLoggingOut(false);
    }
  };

  const roleRowDir = isRTL ? "row-reverse" : "row";

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <DetailHeader title={t("tabProfile")} menu={true} />
      <KeyboardFormView
        scrollRef={coachScroll.props.ref}
        onScroll={coachScroll.props.onScroll}
        scrollEventThrottle={coachScroll.props.scrollEventThrottle}
        style={{ flex: 1, backgroundColor: d.canvasAlt }}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        <View style={{ paddingHorizontal: 16, paddingTop: 10 }}>
          <AnimatedEntrance delay={40}>
            <View
              style={{
                borderRadius: 29,
                overflow: "hidden",
                backgroundColor: d.dark ? d.surface : "#FFFFFF",
                borderWidth: 1,
                borderColor: d.border,
                shadowColor: "#8D1728",
                shadowOpacity: d.dark ? 0 : 0.16,
                shadowRadius: 20,
                shadowOffset: { width: 0, height: 10 },
                elevation: 5,
              }}
            >
              <LinearGradient
                colors={
                  d.dark
                    ? ["#54202C", "#321923", "#22202B"]
                    : ["#B71932", "#D92F45", "#F06469"]
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  paddingHorizontal: 19,
                  paddingTop: 21,
                  paddingBottom: 24,
                }}
              >
                <View
                  pointerEvents="none"
                  style={{
                    position: "absolute",
                    width: 190,
                    height: 190,
                    borderRadius: 95,
                    borderWidth: 1,
                    borderColor: "rgba(255,255,255,0.13)",
                    right: -64,
                    top: -86,
                  }}
                />
                <View
                  pointerEvents="none"
                  style={{
                    position: "absolute",
                    width: 130,
                    height: 130,
                    borderRadius: 65,
                    backgroundColor: "rgba(255,255,255,0.07)",
                    right: 22,
                    bottom: -86,
                  }}
                />
                <View
                  style={{ flexDirection: roleRowDir, alignItems: "center" }}
                >
                  <View
                    style={{
                      padding: 4,
                      borderRadius: 25,
                      borderWidth: 1.5,
                      borderColor: "rgba(255,255,255,0.72)",
                      backgroundColor: "rgba(255,255,255,0.16)",
                    }}
                  >
                    <UserAvatar
                      user={user}
                      size={68}
                      radius={21}
                      fontSize={24}
                      backgroundColor="#FFF0F1"
                      textColor="#A8172E"
                    />
                  </View>
                  <View style={{ flex: 1, marginHorizontal: 14 }}>
                    <Text
                      style={{
                        ...textStyle("h3", "bold"),
                        color: "#FFFFFF",
                        textAlign: isRTL ? "right" : "left",
                      }}
                      numberOfLines={1}
                    >
                      {user?.name ?? t("yourProfile")}
                    </Text>
                    <Text
                      style={{
                        ...textStyle("bodySmall"),
                        color: "rgba(255,255,255,0.82)",
                        marginTop: 4,
                        textAlign: isRTL ? "right" : "left",
                      }}
                      numberOfLines={1}
                    >
                      {user?.email}
                    </Text>
                    {isDonorMode && registered && donorSummary?.bloodType ? (
                      <View
                        style={{
                          alignSelf: isRTL ? "flex-end" : "flex-start",
                          flexDirection: roleRowDir,
                          alignItems: "center",
                          marginTop: 9,
                          borderRadius: 20,
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          backgroundColor: "rgba(255,255,255,0.17)",
                          borderWidth: 1,
                          borderColor: "rgba(255,255,255,0.28)",
                        }}
                      >
                        <Icon symbol="verified" size={14} color="#FFFFFF" />
                        <Text
                          style={{
                            ...textStyle("bodySmall", "semibold"),
                            color: "#FFFFFF",
                            marginHorizontal: 5,
                          }}
                        >
                          {t("verifiedDonorBadgeTemplate").replace(
                            "{group}",
                            donorSummary.bloodType,
                          )}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Pressable
                    onPress={() => router.push("/account-settings")}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel={t("accountSettingsMenu")}
                    style={({ pressed }) => ({
                      width: 42,
                      height: 42,
                      borderRadius: 14,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: pressed
                        ? "rgba(255,255,255,0.30)"
                        : "rgba(255,255,255,0.17)",
                      borderWidth: 1,
                      borderColor: "rgba(255,255,255,0.3)",
                    })}
                  >
                    <Icon symbol="editPencil" size="medium" color="#FFFFFF" />
                  </Pressable>
                </View>
              </LinearGradient>
              <View
                ref={modeCoachRef}
                collapsable={false}
                style={{
                  paddingHorizontal: 17,
                  paddingTop: 15,
                  paddingBottom: 17,
                }}
              >
                <View
                  style={{
                    flexDirection: roleRowDir,
                    alignItems: "center",
                    justifyContent: "space-between",
                    marginBottom: 10,
                  }}
                >
                  <Text style={{ ...textStyle("label", "bold"), color: d.ink }}>
                    {t("activeRoleLabel")}
                  </Text>
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    <View
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: 4,
                        backgroundColor: "#22B887",
                        marginHorizontal: 5,
                      }}
                    />
                    <Text
                      style={{
                        ...textStyle("bodySmall", "semibold"),
                        color: d.muted,
                      }}
                    >
                      {role === "donor" ? t("donorLabel") : t("seekerLabel")}
                    </Text>
                  </View>
                </View>
                <View
                  style={{
                    height: 58,
                    padding: 5,
                    borderRadius: 18,
                    backgroundColor: d.dark ? d.canvasAlt : "#F1F2F6",
                    borderWidth: 1,
                    borderColor: d.borderSoft,
                    flexDirection: roleRowDir,
                  }}
                >
                  {(
                    [
                      {
                        key: "donor",
                        label: t("donorLabel"),
                        icon: "volunteerActivismBold",
                      },
                      {
                        key: "seeker",
                        label: t("seekerLabel"),
                        icon: "searchBold",
                      },
                    ] as const
                  ).map((o) => {
                    const on = role === o.key;
                    return (
                      <Pressable
                        key={o.key}
                        onPress={() => setRole(o.key)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        style={{
                          flex: 1,
                          borderRadius: 14,
                          overflow: "hidden",
                          backgroundColor: on ? d.buttonBottom : "transparent",
                          flexDirection: roleRowDir,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {on ? (
                          <LinearGradient
                            pointerEvents="none"
                            colors={[d.buttonTop, d.buttonBottom]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={StyleSheet.absoluteFill}
                          />
                        ) : null}
                        <Icon
                          symbol={o.icon}
                          size="small"
                          color={on ? "#FFFFFF" : d.muted}
                        />
                        <Text
                          style={{
                            ...textStyle("body", "bold"),
                            color: on ? "#FFFFFF" : d.text2,
                            marginHorizontal: 8,
                          }}
                        >
                          {o.label}
                        </Text>
                        {on ? (
                          <Icon
                            symbol="verified"
                            size="small"
                            color="#FFFFFF"
                          />
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
          </AnimatedEntrance>
        </View>

        <View style={{ paddingHorizontal: 17, paddingTop: 18 }}>
          {isDonorMode && registered === false && (
            // Donor registration — layout measured from the redesign PDF, screen
            // 24b "Donor Registration inline on profile". Same fields, same
            // validation and the same registerDonor() as before.
            <AnimatedEntrance delay={100}>
              <View style={{ marginBottom: 30 }}>
                <View style={{ marginBottom: 14 }}>
                  <Text
                    style={{
                      ...textStyle("bodyLarge", "semibold"),
                      color: d.ink,
                      textAlign: isRTL ? "right" : "left",
                    }}
                  >
                    {t("becomeDonorTitle")}
                  </Text>
                  <Text
                    style={{
                      ...textStyle("bodySmall"),
                      color: d.muted,
                      textAlign: isRTL ? "right" : "left",
                    }}
                  >
                    {t("regUnder2Min")}
                  </Text>
                </View>

                <DCard
                  style={{
                    padding: 17,
                    borderWidth: 1,
                    borderColor: d.border,
                    borderRadius: 20,
                    elevation: 2,
                    shadowColor: "#172033",
                    shadowOpacity: 0.045,
                    shadowRadius: 10,
                    shadowOffset: { width: 0, height: 4 },
                  }}
                >
                  <DSectionLabel>{t("regAboutYou")}</DSectionLabel>
                  <View style={{ marginTop: 10 }}>
                    <FormField
                      label={t("fullNameLabel")}
                      value={form.fullName}
                      onChangeText={(v) =>
                        setForm((f) => ({ ...f, fullName: v }))
                      }
                    />
                  </View>
                  <View style={{ flexDirection: roleRowDir, marginTop: 12 }}>
                    <View
                      style={{
                        flex: 1,
                        [isRTL ? "marginLeft" : "marginRight"]: 9,
                      }}
                    >
                      <FormField
                        label={t("ageLabel")}
                        value={form.age}
                        onChangeText={(v) =>
                          setForm((f) => ({ ...f, age: v.replace(/\D/g, "") }))
                        }
                        keyboardType="number-pad"
                        maxLength={2}
                      />
                      <Text
                        style={{
                          ...textStyle("bodySmall"),
                          color: d.muted,
                          marginTop: 5,
                          textAlign: isRTL ? "right" : "left",
                        }}
                      >
                        {t("regAgeHint")}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Dropdown
                        label={t("genderLabel")}
                        value={form.gender || null}
                        options={[
                          t("maleLabel"),
                          t("femaleLabel"),
                          t("otherLabel"),
                        ]}
                        onSelect={(v) => setForm((f) => ({ ...f, gender: v }))}
                      />
                    </View>
                  </View>

                  <Text
                    style={{
                      ...textStyle("label", "semibold"),
                      color: d.ink,
                      marginTop: 14,
                      marginBottom: 8,
                      textAlign: isRTL ? "right" : "left",
                    }}
                  >
                    {t("bloodGroupLabel2")}
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ flexDirection: roleRowDir }}
                  >
                    {["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map(
                      (g) => {
                        const on = form.bloodType === g;
                        return (
                          <Pressable
                            key={g}
                            onPress={() =>
                              setForm((f) => ({ ...f, bloodType: g }))
                            }
                            accessibilityRole="radio"
                            accessibilityState={{ selected: on }}
                            style={{
                              width: 58,
                              height: 46,
                              borderRadius: BUTTON_RADIUS,
                              borderWidth: 1,
                              borderColor: on ? d.buttonBottom : d.border,
                              backgroundColor: on ? d.buttonBottom : d.surface,
                              alignItems: "center",
                              justifyContent: "center",
                              [isRTL ? "marginLeft" : "marginRight"]: 8,
                            }}
                          >
                            <Text
                              style={{
                                ...textStyle("body", "semibold", "mono"),
                                color: on ? "#FFFFFF" : d.ink,
                              }}
                            >
                              {g.replace("-", "−")}
                            </Text>
                          </Pressable>
                        );
                      },
                    )}
                  </ScrollView>
                  <Text
                    style={{
                      ...textStyle("bodySmall"),
                      color: d.muted,
                      marginTop: 8,
                      textAlign: isRTL ? "right" : "left",
                    }}
                  >
                    {t("regScrollGroups")}
                  </Text>

                  <View style={{ marginTop: 14 }}>
                    <FormField
                      label={t("mobileNumberLabel")}
                      prefix={
                        form.mobileNumber.startsWith("+") &&
                        !form.mobileNumber.startsWith("+92")
                          ? undefined
                          : "+92"
                      }
                      value={form.mobileNumber.replace(/^\+92\s?/, "")}
                      onChangeText={(v) =>
                        setForm((f) => ({
                          ...f,
                          mobileNumber:
                            v.startsWith("+") && !v.startsWith("+92")
                              ? v
                              : `+92 ${v.replace(/^\+92\s?/, "")}`,
                        }))
                      }
                      keyboardType="phone-pad"
                      placeholder="300 1234567"
                    />
                  </View>
                </DCard>

                <DCard
                  style={{
                    padding: 17,
                    marginTop: 14,
                    borderWidth: 1,
                    borderColor: d.border,
                    borderRadius: 20,
                    elevation: 2,
                    shadowColor: "#172033",
                    shadowOpacity: 0.045,
                    shadowRadius: 10,
                    shadowOffset: { width: 0, height: 4 },
                  }}
                >
                  <DSectionLabel>{t("regWhereDonate")}</DSectionLabel>
                  {coords ? (
                    <View
                      style={{
                        marginTop: 10,
                        flexDirection: roleRowDir,
                        alignItems: "center",
                        backgroundColor: d.tealTint,
                        borderColor: d.teal,
                        borderWidth: 1,
                        borderRadius: 10,
                        padding: 11,
                      }}
                    >
                      <Icon symbol="locationOn" size="small" tone="active" />
                      <View
                        style={[
                          { flex: 1 },
                          isRTL ? { marginRight: 10 } : { marginLeft: 10 },
                        ]}
                      >
                        <Text
                          style={{
                            ...textStyle("label", "semibold"),
                            color: d.teal,
                            textAlign: isRTL ? "right" : "left",
                          }}
                        >
                          {areaAutoFilled
                            ? t("areaAutoFilledFromLocation")
                            : t("locationCapturedTapRefresh")}
                        </Text>
                      </View>
                      <Pressable
                        onPress={captureLocation}
                        disabled={locating}
                        hitSlop={8}
                      >
                        <Text
                          style={{
                            ...textStyle("bodySmall", "semibold"),
                            color: d.teal,
                          }}
                        >
                          {t("recaptureLocation")}
                        </Text>
                      </Pressable>
                    </View>
                  ) : (
                    <Pressable
                      onPress={captureLocation}
                      disabled={locating}
                      accessibilityRole="button"
                      style={{
                        marginTop: 10,
                        height: 54,
                        borderRadius: 16,
                        borderWidth: 1,
                        borderColor: d.teal,
                        backgroundColor: d.tealTint,
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "center",
                        opacity: locating ? 0.6 : 1,
                      }}
                    >
                      <Icon symbol="locationOn" size="small" tone="active" />
                      <Text
                        style={{
                          ...textStyle("body", "semibold"),
                          color: d.teal,
                          marginLeft: 9,
                        }}
                      >
                        {locating ? t("gettingLocation") : t("regUseLocation")}
                      </Text>
                    </Pressable>
                  )}
                  <View style={{ flexDirection: roleRowDir, marginTop: 14 }}>
                    <View
                      style={{
                        flex: 1,
                        [isRTL ? "marginLeft" : "marginRight"]: 9,
                      }}
                    >
                      <Dropdown
                        label={t("provinceLabel")}
                        value={form.province || null}
                        options={provinceList}
                        onSelect={(v) => {
                          setAreaAutoFilled(false);
                          setForm((f) => ({ ...f, province: v, district: "" }));
                        }}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Dropdown
                        label={t("districtCityLabel")}
                        value={form.district || null}
                        options={
                          form.province ? (locations[form.province] ?? []) : []
                        }
                        onSelect={(v) => {
                          setAreaAutoFilled(false);
                          setForm((f) => ({ ...f, district: v }));
                        }}
                        disabled={!form.province}
                      />
                    </View>
                  </View>
                </DCard>

                <DCard
                  style={{
                    padding: 17,
                    marginTop: 14,
                    borderWidth: 1,
                    borderColor: d.border,
                    borderRadius: 20,
                    elevation: 2,
                    shadowColor: "#172033",
                    shadowOpacity: 0.045,
                    shadowRadius: 10,
                    shadowOffset: { width: 0, height: 4 },
                  }}
                >
                  <DonorTypePicker value={donorKind} onChange={setDonorKind} />
                </DCard>

                <Pressable
                  onPress={registerDonor}
                  disabled={saving}
                  accessibilityRole="button"
                  style={({ pressed }) => ({
                    marginTop: 15,
                    height: 56,
                    borderRadius: 30,
                    backgroundColor: d.buttonBottom,
                    borderWidth: 1,
                    borderColor: d.buttonBottom,
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: saving ? 0.6 : pressed ? 0.9 : 1,
                  })}
                >
                  <Text
                    style={{
                      ...textStyle("bodyLarge", "semibold"),
                      color: "#FFFFFF",
                    }}
                  >
                    {t("regSaveJoin")}
                  </Text>
                </Pressable>
              </View>
            </AnimatedEntrance>
          )}

          <View ref={addressCoachRef} collapsable={false}>
          <MenuGroup
            isRTL={isRTL}
            label={t("identitySectionLabel")}
            delay={150}
            rows={[
              // Donor-only controls: donor mode AND a registered donor profile.
              // Seeker mode (registered or not) and unregistered donor mode never
              // see them; general account rows below always stay.
              ...(isDonorMode && registered === true
                ? [
                    {
                      icon: "badge",
                      color: d.red,
                      label: t("digitalDonorCard"),
                      to: "/donor-card",
                    },
                    {
                      icon: "editNote",
                      color: d.red,
                      label: t("editDonorProfile"),
                      to: "/edit-profile",
                    },
                  ]
                : []),
              {
                icon: "g_F14D",
                color: d.red,
                label: t("manageAddressesLabel"),
                to: "/manage-addresses",
                value: addressCount
                  ? t("savedCountTemplate").replace("{n}", String(addressCount))
                  : undefined,
              },
            ]}
          />
          </View>
          <MenuGroup
            isRTL={isRTL}
            style={{ marginTop: 15 }}
            label={t("communitySectionLabel")}
            delay={230}
            rows={[
              {
                icon: "groups",
                color: d.red,
                label: t("ourHeroes"),
                to: "/heroes",
              },
              {
                icon: "g_EFB5",
                color: d.red,
                label: t("reviewsRatings"),
                to: "/reviews",
              },
              {
                icon: "apartment",
                color: d.red,
                label: t("directoriesLabel"),
                to: "/directories",
              },
              {
                // Other Services: the person's organization workspace (register and
                // manage a blood bank). Hospitals and ambulances keep the listing form.
                icon: "storefront",
                color: d.red,
                label: orgT("switchToServices"),
                onPress: async () => {
                  await enterServicesMode();
                  router.replace("/organization");
                },
              },
            ]}
          />
          <View ref={accountCoachRef} collapsable={false}>
          <MenuGroup
            isRTL={isRTL}
            style={{ marginTop: 15 }}
            label={t("accountSectionLabel")}
            delay={310}
            rows={[
              {
                icon: "settings",
                color: d.red,
                label: t("accountSettingsMenu"),
                to: "/account-settings",
              },
              {
                icon: "notifications",
                color: d.red,
                label: t("notificationPrefsMenu"),
                to: "/notification-preferences",
              },
              {
                icon: "help",
                color: d.red,
                label:
                  language === "ur" ? "کال الرٹس سیٹ اپ" : "Call alerts setup",
                to: "/call-alerts-setup",
              },
              {
                icon: "shield",
                color: d.red,
                label: t("privacyDataMenu"),
                to: "/privacy-data",
              },
              {
                icon: "language",
                color: d.red,
                label: t("languageMenuPrefix"),
                value: language === "ur" ? "اردو" : "English",
                to: "/language",
              },
            ]}
          />
          </View>
          <View ref={helpCoachRef} collapsable={false}>
          <MenuGroup
            isRTL={isRTL}
            style={{ marginTop: 15 }}
            label={t("supportLegalSectionLabel")}
            delay={390}
            rows={[
              {
                icon: "help",
                color: d.red,
                label: t("helpCenterMenu"),
                to: "/help-center",
              },
              {
                icon: "info",
                color: d.red,
                label: t("aboutRow"),
                to: "/about",
              },
            ]}
          />
          </View>

          {/* Destructive action lives in its own block, well clear of the
            menu rows above — never adjacent to a Save/confirm action. */}
          <AnimatedEntrance delay={460}>
            <Pressable
              onPress={logout}
              disabled={loggingOut}
              accessibilityRole="button"
              style={({ pressed }) => ({
                marginTop: 15,
                height: 56,
                borderRadius: 17,
                borderWidth: 1,
                borderColor: d.dark ? d.red + "66" : "#F1CFCB",
                backgroundColor: d.surface,
                flexDirection: roleRowDir,
                elevation: 1,
                shadowColor: "#172033",
                shadowOpacity: 0.035,
                shadowRadius: 8,
                shadowOffset: { width: 0, height: 3 },
                alignItems: "center",
                justifyContent: "center",
                opacity: loggingOut ? 0.6 : pressed ? 0.9 : 1,
              })}
            >
              <Icon symbol="logoutBold" size="small" color={d.red} />
              <Text
                style={{
                  ...textStyle("button"),
                  color: d.red,
                  marginHorizontal: 9,
                }}
              >
                {t("logOut")}
              </Text>
            </Pressable>
          </AnimatedEntrance>
        </View>
        <LogoutOverlay visible={loggingOut} />
      </KeyboardFormView>
      <CoachMarks
        active={registered !== null}
        screen="profile"
        scroller={coachScroll.scroller}
        steps={[
          { title: t("coachProfileModeTitle"), description: t("coachProfileModeBody"), target: modeCoachRef },
          { title: t("coachProfileAddressTitle"), description: t("coachProfileAddressBody"), target: addressCoachRef },
          { title: t("coachProfileAccountTitle"), description: t("coachProfileAccountBody"), target: accountCoachRef },
          { title: t("coachProfileHelpTitle"), description: t("coachProfileHelpBody"), target: helpCoachRef },
        ]}
      />
    </View>
  );
}
