// import React, { useEffect, useState } from "react";
// import {
//   View,
//   Text,
//   Pressable,
//   ActivityIndicator,
//   StyleSheet,
// } from "react-native";
// import { useRouter } from "expo-router";
// import * as Location from "expo-location";
// import { useDesign } from "../src/theme/redesign";
// import Dropdown from "../src/components/Dropdown";
// import BloodDrop from "../src/components/BloodDrop";
// import {
//   Card,
//   DetailHeader,
//   FormField,
//   LargeButton,
//   SectionLabel,
// } from "../src/components/DesignKit";
// import KeyboardFormView from "../src/components/KeyboardFormView";
// import { donorApi } from "../src/api/donor";
// import { apiError } from "../src/api/client";
// import {
//   pakistanLocations as fallbackLocations,
//   provinces as fallbackProvinces,
// } from "../src/data/pakistanLocations";
// import { miscApi } from "../src/api/misc";
// import { useLanguage } from "../src/context/LanguageContext";
// import { useAlert } from "../src/context/AlertContext";
// import { resolveAreaFromCoords } from "../src/utils/geo";
// import ScreenLoader from "../src/components/ScreenLoader";
// import { textStyle } from "../src/theme/typography";
// import RequireAuth from "../src/components/RequireAuth";
// import RequireMode from "../src/components/RequireMode";
// import DonorTypePicker, { DonorTypeValue } from "../src/components/DonorTypePicker";
// const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

// // Real save, via the backend's existing PUT /donors/update-profile (accepts any
// // donor field — already had a 90-day post-donation lock on isAvailable built in).
// function EditProfileScreen() {
//   const d = useDesign();
//   const { t, isRTL } = useLanguage();
//   const alert = useAlert();
//   const router = useRouter();

//   const [form, setForm] = useState({
//     fullName: "",
//     mobileNumber: "",
//     bloodType: "",
//     province: "",
//     district: "",
//   });
//   const [locations, setLocations] =
//     useState<Record<string, string[]>>(fallbackLocations);
//   const [provinceList, setProvinceList] = useState<string[]>(fallbackProvinces);
//   const [loading, setLoading] = useState(true);
//   // Whether the signed-in user has an actual donor profile — drives whether
//   // this screen shows the real edit form / delete button, or a "Become a
//   // Blood Donor" conversion card instead (null while still loading).
//   const [registered, setRegistered] = useState<boolean | null>(null);
//   const [saving, setSaving] = useState(false);
//   const [donorKind, setDonorKind] = useState<DonorTypeValue>({ donorType: "VOLUNTARY", compensationRange: null });
//   const [deleting, setDeleting] = useState(false);

//   // Live-location capture, mirroring the same flow (and same
//   // resolveAreaFromCoords reverse-geocode helper) used on donor
//   // registration in app/(tabs)/profile.tsx, so updating location here works
//   // the same way it does at signup: capture GPS, auto-fill province/city
//   // from it, and let the donor adjust the dropdowns manually if needed.
//   const [coords, setCoords] = useState<{
//     latitude: number;
//     longitude: number;
//   } | null>(null);
//   const [locating, setLocating] = useState(false);
//   const [areaAutoFilled, setAreaAutoFilled] = useState(false);

//   useEffect(() => {
//     donorApi
//       .checkStatus()
//       .then((res) => {
//         setRegistered(!!res.data.registered);
//         if (res.data.registered) {
//           const d = res.data.donor;
//           setForm({
//             fullName: d.fullName ?? "",
//             mobileNumber: d.mobileNumber ?? "",
//             bloodType: d.bloodType ?? "",
//             province: d.province ?? "",
//             district: d.district ?? "",
//           });
//           setDonorKind({
//             donorType: d.donorType === "COMPENSATION" ? "COMPENSATION" : "VOLUNTARY",
//             compensationRange: d.compensationRange ?? null,
//           });
//           if (
//             typeof d.location?.latitude === "number" &&
//             typeof d.location?.longitude === "number"
//           ) {
//             setCoords({
//               latitude: d.location.latitude,
//               longitude: d.location.longitude,
//             });
//           }
//         }
//       })
//       .catch(() => setRegistered(false))
//       .finally(() => setLoading(false));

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
//       .catch(() => {});
//   }, []);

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
//         // A fresh capture reflects the donor's actual, current position, so
//         // it overwrites whatever was set before — not just fills blanks.
//         setForm((prev) => ({
//           ...prev,
//           province: area.province as string,
//           district: area.city ?? "",
//         }));
//         setAreaAutoFilled(true);
//       } else {
//         setAreaAutoFilled(false);
//         alert(t("couldntDetectAreaTitle"), t("couldntDetectAreaBody"));
//       }
//     } catch (err: any) {
//       alert(t("couldntGetLocation"), apiError(err).message);
//     } finally {
//       setLocating(false);
//     }
//   };

//   const save = async () => {
//     setSaving(true);
//     try {
//       await donorApi.updateProfile({
//         ...form,
//         location: coords ?? undefined,
//         donorType: donorKind.donorType,
//         compensationRange: donorKind.donorType === "COMPENSATION" ? donorKind.compensationRange : null,
//       });
//       alert(t("savedTitle"), t("profileUpdatedBody"));
//       router.back();
//     } catch (err: any) {
//       alert(t("couldntSave"), apiError(err).message);
//     } finally {
//       setSaving(false);
//     }
//   };

//   const deleteProfile = () => {
//     alert(t("deleteDonorProfileTitle"), t("deleteDonorProfileBody"), [
//       { text: t("cancel"), style: "cancel" },
//       {
//         text: t("delete"),
//         style: "destructive",
//         onPress: async () => {
//           setDeleting(true);
//           try {
//             await donorApi.deleteProfile();
//             alert(t("donorProfileDeletedTitle"), t("donorProfileDeletedBody"));
//             // Profile tab re-checks donor status on focus (useFocusEffect),
//             // so it will correctly show the registration form again.
//             router.replace("/(tabs)/profile");
//           } catch (err: any) {
//             alert(t("couldntDeleteProfile"), apiError(err).message);
//           } finally {
//             setDeleting(false);
//           }
//         },
//       },
//     ]);
//   };

//   const align = isRTL ? "right" : "left";
//   const rowDir = isRTL ? "row-reverse" : "row";
//   // Back arrow always lands on Profile, even if this screen was opened cold.
//   const goBack = () =>
//     router.canGoBack() ? router.back() : router.replace("/(tabs)/profile");

//   // Same label style as FormField so the pickers line up with the text inputs
//   // (mirrors the Add Address form).
//   const pickerLabel = (text: string) => (
//     <Text
//       style={{
//         ...textStyle("label", "semibold"),
//         color: d.ink,
//         marginBottom: 5,
//         textAlign: align,
//       }}
//     >
//       {text}
//     </Text>
//   );

//   if (loading) {
//     return (
//       <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
//         <DetailHeader title={t("editDonorProfileHeader")} onBack={goBack} />
//         <ScreenLoader />
//       </View>
//     );
//   }

//   // Not a registered donor: there's no donor profile to edit or delete, so
//   // show a clean conversion card instead of an empty form and a Delete
//   // Donor Profile button that would do nothing for them.
//   if (registered === false) {
//     return (
//       <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
//         <DetailHeader title={t("editDonorProfileHeader")} onBack={goBack} />
//         <KeyboardFormView
//           style={{ flex: 1, backgroundColor: d.canvasAlt }}
//           contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
//           showsVerticalScrollIndicator={false}
//         >
//           <Card
//             style={{
//               alignItems: "center",
//               paddingVertical: 28,
//               paddingHorizontal: 20,
//             }}
//           >
//             <View style={{ marginBottom: 10 }}><BloodDrop width={44} /></View>
//             <Text
//               style={{
//                 ...textStyle("h3"),
//                 color: d.ink,
//                 marginBottom: 8,
//                 textAlign: "center",
//               }}
//             >
//               {t("becomeDonorTitle")}
//             </Text>
//             <Text
//               style={{
//                 ...textStyle("label", "regular"),
//                 color: d.text2,
//                 textAlign: "center",
//                 marginBottom: 20,
//               }}
//             >
//               {t("notDonorYetDesc")}
//             </Text>
//             <LargeButton
//               label={t("becomeDonorButton")}
//               onPress={() => router.replace("/(tabs)/profile")}
//               style={{ alignSelf: "stretch" }}
//             />
//           </Card>
//         </KeyboardFormView>
//       </View>
//     );
//   }

//   return (
//     <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
//       <DetailHeader title={t("editDonorProfileHeader")} onBack={goBack} />
//       <KeyboardFormView
//         style={{ flex: 1, backgroundColor: d.canvasAlt }}
//         contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
//         showsVerticalScrollIndicator={false}
//       >
//         {/* Personal details */}
//         <Card style={{ padding: 15 }}>
//           <View style={styles.field}>
//             <FormField
//               label={t("fullNameLabel")}
//               value={form.fullName}
//               onChangeText={(v) => setForm({ ...form, fullName: v })}
//               placeholder={t("fullNameLabel")}
//             />
//           </View>
//           <View style={styles.field}>
//             <FormField
//               label={t("mobileNumberLabel")}
//               value={form.mobileNumber}
//               onChangeText={(v) => setForm({ ...form, mobileNumber: v })}
//               keyboardType="phone-pad"
//               placeholder="03XX XXXXXXX"
//             />
//           </View>
//           <View>
//             {pickerLabel(t("bloodGroupLabel2"))}
//             <Dropdown
//               compact
//               label={t("bloodGroupLabel2")}
//               value={form.bloodType || null}
//               options={BLOOD_GROUPS}
//               onSelect={(v) => setForm({ ...form, bloodType: v })}
//             />
//           </View>
//         </Card>

//         {/* Voluntary vs Compensation */}
//         <Card style={{ padding: 15, marginTop: 15 }}>
//           <DonorTypePicker value={donorKind} onChange={setDonorKind} />
//         </Card>

//         {/* Location */}
//         <Card style={{ padding: 15, marginTop: 15 }}>
//           <SectionLabel style={{ marginBottom: 6 }}>
//             {t("provinceLabel") + " / " + t("districtCityLabel")}
//           </SectionLabel>
//           <Text
//             style={{
//               ...textStyle("label", "regular"),
//               color: d.text2,
//               marginBottom: 12,
//               textAlign: align,
//             }}
//           >
//             {t("liveLocationUpdateDesc")}
//           </Text>
//           {coords ? (
//             <View
//               style={[
//                 styles.locBox,
//                 {
//                   flexDirection: rowDir,
//                   borderColor: d.okBorder,
//                   backgroundColor: d.okBg,
//                 },
//               ]}
//             >
//               <View style={{ flex: 1 }}>
//                 <Text
//                   style={{
//                     ...textStyle("label", "semibold"),
//                     color: d.okText,
//                     textAlign: align,
//                   }}
//                 >
//                   {areaAutoFilled
//                     ? t("areaAutoFilledFromLocation")
//                     : t("locationCapturedTapRefresh")}
//                 </Text>
//                 <Text
//                   style={{
//                     ...textStyle("bodySmall", "regular", "mono"),
//                     color: d.okText,
//                     marginTop: 2,
//                     textAlign: align,
//                   }}
//                 >
//                   {coords.latitude.toFixed(5)}, {coords.longitude.toFixed(5)}
//                 </Text>
//               </View>
//               <Pressable
//                 onPress={captureLocation}
//                 disabled={locating}
//                 hitSlop={8}
//                 accessibilityRole="button"
//               >
//                 <Text
//                   style={{
//                     ...textStyle("label", "semibold"),
//                     color: d.teal,
//                     opacity: locating ? 0.5 : 1,
//                   }}
//                 >
//                   {t("recaptureLocation")}
//                 </Text>
//               </Pressable>
//             </View>
//           ) : (
//             <LargeButton
//               variant="outline"
//               height={48}
//               label={
//                 locating
//                   ? t("gettingLocation")
//                   : t("useMyCurrentLocationRecommended")
//               }
//               onPress={captureLocation}
//               disabled={locating}
//               icon={locating ? <ActivityIndicator color={d.ink} /> : undefined}
//             />
//           )}

//           <Text
//             style={{
//               ...textStyle("bodySmall"),
//               color: d.muted,
//               marginTop: 14,
//               marginBottom: 12,
//               textAlign: align,
//             }}
//           >
//             {t("orDividerLabel")}
//           </Text>
//           <View style={styles.field}>
//             {pickerLabel(t("provinceLabel"))}
//             <Dropdown
//               compact
//               label={t("provinceLabel")}
//               value={form.province || null}
//               options={provinceList}
//               onSelect={(v) => {
//                 setAreaAutoFilled(false);
//                 setForm({ ...form, province: v, district: "" });
//               }}
//             />
//           </View>
//           <View>
//             {pickerLabel(t("districtCityLabel"))}
//             <Dropdown
//               compact
//               label={t("districtCityLabel")}
//               value={form.district || null}
//               options={form.province ? (locations[form.province] ?? []) : []}
//               onSelect={(v) => {
//                 setAreaAutoFilled(false);
//                 setForm({ ...form, district: v });
//               }}
//               disabled={!form.province}
//             />
//           </View>
//         </Card>

//         {/* Primary + secondary actions */}
//         <LargeButton
//           label={t("saveChanges")}
//           onPress={save}
//           disabled={saving || deleting}
//           icon={saving ? <ActivityIndicator color="#FFFFFF" /> : undefined}
//           style={{ marginTop: 20 }}
//         />
//         <LargeButton
//           label={t("cancel")}
//           variant="outline"
//           onPress={goBack}
//           disabled={saving || deleting}
//           style={{ marginTop: 10 }}
//         />

//         {/* Danger zone — unchanged behaviour, restyled. */}
//         <Card tone="danger" style={{ padding: 15, marginTop: 24 }}>
//           <SectionLabel style={{ marginBottom: 8 }}>
//             {t("dangerZoneSection")}
//           </SectionLabel>
//           <Text
//             style={{
//               ...textStyle("label", "regular"),
//               color: d.text2,
//               marginBottom: 14,
//               textAlign: align,
//             }}
//           >
//             {t("deleteDonorProfileBody")}
//           </Text>
//           <LargeButton
//             label={t("deleteDonorProfileButton")}
//             variant="red"
//             height={48}
//             onPress={deleteProfile}
//             disabled={deleting || saving}
//             icon={deleting ? <ActivityIndicator color="#FFFFFF" /> : undefined}
//           />
//         </Card>
//       </KeyboardFormView>
//     </View>
//   );
// }

// const styles = StyleSheet.create({
//   field: { marginBottom: 14 },
//   locBox: {
//     alignItems: "center",
//     borderWidth: 1,
//     borderRadius: 14,
//     paddingHorizontal: 12,
//     paddingVertical: 11,
//   },
// });

// // Donor-only screen: reached by deep link / notification link / router.push
// // while Seeker mode is active, it shows a mode-switch prompt instead of the
// // donor UI (see components/RequireMode.tsx).
// export default function EditProfile() {
//   return (
//     <RequireAuth>
//       <RequireMode mode="donor">
//         <EditProfileScreen />
//       </RequireMode>
//     </RequireAuth>
//   );
// }

import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Pressable,
  ActivityIndicator,
  StyleSheet,
  Animated,
} from "react-native";
import { useRouter } from "expo-router";
import * as Location from "expo-location";
import { useDesign } from "../src/theme/redesign";
import Dropdown from "../src/components/Dropdown";
import BloodDrop from "../src/components/BloodDrop";
import Icon from "../src/components/Icon";
import {
  Card,
  DetailHeader,
  FormField,
  LargeButton,
} from "../src/components/DesignKit";
import KeyboardFormView from "../src/components/KeyboardFormView";
import { donorApi } from "../src/api/donor";
import { apiError } from "../src/api/client";
import {
  pakistanLocations as fallbackLocations,
  provinces as fallbackProvinces,
} from "../src/data/pakistanLocations";
import { miscApi } from "../src/api/misc";
import { useLanguage } from "../src/context/LanguageContext";
import { useAlert } from "../src/context/AlertContext";
import { resolveAreaFromCoords } from "../src/utils/geo";
import ScreenLoader from "../src/components/ScreenLoader";
import { textStyle } from "../src/theme/typography";
import RequireAuth from "../src/components/RequireAuth";
import RequireMode from "../src/components/RequireMode";
import DonorTypePicker, {
  DonorTypeValue,
} from "../src/components/DonorTypePicker";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

function EditProfileScreen() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  const [form, setForm] = useState({
    fullName: "",
    mobileNumber: "",
    bloodType: "",
    province: "",
    district: "",
  });
  const [locations, setLocations] =
    useState<Record<string, string[]>>(fallbackLocations);
  const [provinceList, setProvinceList] = useState<string[]>(fallbackProvinces);
  const [loading, setLoading] = useState(true);
  const [registered, setRegistered] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [donorKind, setDonorKind] = useState<DonorTypeValue>({
    donorType: "VOLUNTARY",
    compensationRange: null,
  });
  const [deleting, setDeleting] = useState(false);
  const [coords, setCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [locating, setLocating] = useState(false);
  const [areaAutoFilled, setAreaAutoFilled] = useState(false);

  // Staggered section entrance: restrained motion, with native-driver transforms only.
  const intro = useRef(new Animated.Value(0)).current;
  const personal = useRef(new Animated.Value(0)).current;
  const donor = useRef(new Animated.Value(0)).current;
  const location = useRef(new Animated.Value(0)).current;
  const actions = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.stagger(
      80,
      [intro, personal, donor, location, actions].map((v) =>
        Animated.spring(v, {
          toValue: 1,
          useNativeDriver: true,
          damping: 18,
          stiffness: 125,
          mass: 0.8,
        }),
      ),
    ).start();
  }, [intro, personal, donor, location, actions]);
  const enter = (v: Animated.Value) => ({
    opacity: v,
    transform: [
      {
        translateY: v.interpolate({ inputRange: [0, 1], outputRange: [17, 0] }),
      },
      { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.985, 1] }) },
    ],
  });

  useEffect(() => {
    donorApi
      .checkStatus()
      .then((res) => {
        setRegistered(!!res.data.registered);
        if (res.data.registered) {
          const donorData = res.data.donor;
          setForm({
            fullName: donorData.fullName ?? "",
            mobileNumber: donorData.mobileNumber ?? "",
            bloodType: donorData.bloodType ?? "",
            province: donorData.province ?? "",
            district: donorData.district ?? "",
          });
          setDonorKind({
            donorType:
              donorData.donorType === "COMPENSATION"
                ? "COMPENSATION"
                : "VOLUNTARY",
            compensationRange: donorData.compensationRange ?? null,
          });
          if (
            typeof donorData.location?.latitude === "number" &&
            typeof donorData.location?.longitude === "number"
          ) {
            setCoords({
              latitude: donorData.location.latitude,
              longitude: donorData.location.longitude,
            });
          }
        }
      })
      .catch(() => setRegistered(false))
      .finally(() => setLoading(false));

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
      .catch(() => {});
  }, []);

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
      const nextCoords = {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      };
      setCoords(nextCoords);
      const area = await resolveAreaFromCoords(
        nextCoords.latitude,
        nextCoords.longitude,
        provinceList,
        locations,
      );
      if (area.province) {
        setForm((prev) => ({
          ...prev,
          province: area.province as string,
          district: area.city ?? "",
        }));
        setAreaAutoFilled(true);
      } else {
        setAreaAutoFilled(false);
        alert(t("couldntDetectAreaTitle"), t("couldntDetectAreaBody"));
      }
    } catch (err: any) {
      alert(t("couldntGetLocation"), apiError(err).message);
    } finally {
      setLocating(false);
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      await donorApi.updateProfile({
        ...form,
        location: coords ?? undefined,
        donorType: donorKind.donorType,
        compensationRange:
          donorKind.donorType === "COMPENSATION"
            ? donorKind.compensationRange
            : null,
      });
      alert(t("savedTitle"), t("profileUpdatedBody"));
      router.back();
    } catch (err: any) {
      alert(t("couldntSave"), apiError(err).message);
    } finally {
      setSaving(false);
    }
  };

  const deleteProfile = () => {
    alert(t("deleteDonorProfileTitle"), t("deleteDonorProfileBody"), [
      { text: t("cancel"), style: "cancel" },
      {
        text: t("delete"),
        style: "destructive",
        onPress: async () => {
          setDeleting(true);
          try {
            await donorApi.deleteProfile();
            alert(t("donorProfileDeletedTitle"), t("donorProfileDeletedBody"));
            router.replace("/(tabs)/profile");
          } catch (err: any) {
            alert(t("couldntDeleteProfile"), apiError(err).message);
          } finally {
            setDeleting(false);
          }
        },
      },
    ]);
  };

  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";
  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace("/(tabs)/profile");
  const pickerLabel = (label: string) => (
    <Text
      style={{
        ...textStyle("label", "semibold"),
        color: d.ink,
        marginBottom: 8,
        textAlign: align,
      }}
    >
      {label}
    </Text>
  );
  const sectionHeading = (symbol: string, title: string, subtitle?: string) => (
    <View style={[styles.sectionHeading, { flexDirection: rowDir }]}>
      <View style={styles.sectionIcon}>
        <Icon symbol={symbol} size="medium" color="#C62835" />
      </View>
      <View style={{ flex: 1 }}>
        <Text
          style={{
            ...textStyle("body", "bold"),
            color: d.ink,
            textAlign: align,
          }}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            style={{
              ...textStyle("caption"),
              color: d.muted,
              marginTop: 2,
              textAlign: align,
            }}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
    </View>
  );

  if (loading)
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader title={t("editDonorProfileHeader")} onBack={goBack} />
        <ScreenLoader />
      </View>
    );

  if (registered === false) {
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader title={t("editDonorProfileHeader")} onBack={goBack} />
        <KeyboardFormView
          style={{ flex: 1, backgroundColor: d.canvasAlt }}
          contentContainerStyle={{
            padding: 17,
            paddingBottom: 48,
            flexGrow: 1,
            justifyContent: "center",
          }}
          showsVerticalScrollIndicator={false}
        >
          <Animated.View style={enter(intro)}>
            <Card premium style={styles.conversionCard}>
              <View style={styles.conversionHalo}>
                <BloodDrop width={48} />
              </View>
              <Text
                style={{
                  ...textStyle("h3", "bold"),
                  color: d.ink,
                  marginBottom: 9,
                  textAlign: "center",
                }}
              >
                {t("becomeDonorTitle")}
              </Text>
              <Text
                style={{
                  ...textStyle("bodySmall"),
                  color: d.text2,
                  textAlign: "center",
                  marginBottom: 22,
                  lineHeight: 21,
                }}
              >
                {t("notDonorYetDesc")}
              </Text>
              <LargeButton
                premium
                label={t("becomeDonorButton")}
                onPress={() => router.replace("/(tabs)/profile")}
                style={{ alignSelf: "stretch" }}
              />
            </Card>
          </Animated.View>
        </KeyboardFormView>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("editDonorProfileHeader")} onBack={goBack} />
      <KeyboardFormView
        style={{ flex: 1, backgroundColor: d.canvasAlt }}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 13,
          paddingBottom: 110,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View style={enter(intro)}>
          <View
            style={[
              styles.hero,
              { backgroundColor: d.surface, borderColor: d.borderSoft },
            ]}
          >
            <View pointerEvents="none" style={styles.heroOrb} />
            <View style={[styles.heroTop, { flexDirection: rowDir }]}>
              <View style={styles.heroMark}>
                <BloodDrop width={31} />
              </View>
              <View style={{ flex: 1, marginHorizontal: 12 }}>
                <Text
                  style={{
                    ...textStyle("h3", "bold"),
                    color: d.ink,
                    textAlign: align,
                  }}
                >
                  {t("editDonorProfileHeader")}
                </Text>
                <Text
                  style={{
                    ...textStyle("bodySmall"),
                    color: d.muted,
                    marginTop: 4,
                    lineHeight: 19,
                    textAlign: align,
                  }}
                >
                  {t("liveLocationUpdateDesc")}
                </Text>
              </View>
              <View style={styles.verifiedBadge}>
                <Icon symbol="verified" size="medium" color="#FFFFFF" />
              </View>
            </View>
            <View
              style={[
                styles.heroFooter,
                { flexDirection: rowDir, borderTopColor: d.borderSoft },
              ]}
            >
              <View style={styles.heroDot} />
              <Text
                style={{ ...textStyle("caption", "semibold"), color: d.text2 }}
              >
                {t("bloodGroupLabel2")}: {form.bloodType || "—"}
              </Text>
              <View style={styles.heroDivider} />
              <Text
                style={{ ...textStyle("caption", "medium"), color: d.muted }}
              >
                {t("provinceLabel")}: {form.province || "—"}
              </Text>
            </View>
          </View>
        </Animated.View>

        <Animated.View style={enter(personal)}>
          {sectionHeading("person", t("fullNameLabel"), t("mobileNumberLabel"))}
          <Card premium style={styles.premiumCard}>
            <View style={styles.field}>
              <FormField
                premium
                label={t("fullNameLabel")}
                value={form.fullName}
                onChangeText={(v) => setForm({ ...form, fullName: v })}
                placeholder={t("fullNameLabel")}
              />
            </View>
            <View style={styles.field}>
              <FormField
                premium
                label={t("mobileNumberLabel")}
                value={form.mobileNumber}
                onChangeText={(v) => setForm({ ...form, mobileNumber: v })}
                keyboardType="phone-pad"
                placeholder="03XX XXXXXXX"
              />
            </View>
            <View>
              {pickerLabel(t("bloodGroupLabel2"))}
              <View style={styles.dropdownShell}>
                <Dropdown
                  premium
                  compact
                  label={t("bloodGroupLabel2")}
                  value={form.bloodType || null}
                  options={BLOOD_GROUPS}
                  onSelect={(v) => setForm({ ...form, bloodType: v })}
                />
              </View>
            </View>
          </Card>
        </Animated.View>

        <Animated.View style={enter(donor)}>
          <View style={{ marginTop: 20 }}>
            {sectionHeading("volunteerActivism", t("donorType"))}
          </View>
          <Card premium style={[styles.premiumCard, { padding: 16 }]}>
            <DonorTypePicker
              premium
              value={donorKind}
              onChange={setDonorKind}
            />
          </Card>
        </Animated.View>

        <Animated.View style={enter(location)}>
          <View style={{ marginTop: 20 }}>
            {sectionHeading(
              "locationOn",
              t("provinceLabel") + " / " + t("districtCityLabel"),
              t("liveLocationUpdateDesc"),
            )}
          </View>
          <Card premium style={styles.premiumCard}>
            <View style={[styles.locationIntro, { flexDirection: rowDir }]}>
              <View style={styles.locationIcon}>
                <Icon symbol="myLocation" size="medium" color="#0D9488" />
              </View>
              <Text
                style={{
                  flex: 1,
                  ...textStyle("bodySmall"),
                  color: d.text2,
                  lineHeight: 20,
                  marginHorizontal: 10,
                  textAlign: align,
                }}
              >
                {t("liveLocationUpdateDesc")}
              </Text>
            </View>
            {coords ? (
              <View
                style={[
                  styles.locBox,
                  {
                    flexDirection: rowDir,
                    borderColor: d.okBorder,
                    backgroundColor: d.okBg,
                  },
                ]}
              >
                <View style={styles.locationCheck}>
                  <Icon symbol="checkCircle" size="medium" color={d.okText} />
                </View>
                <View style={{ flex: 1, marginHorizontal: 10 }}>
                  <Text
                    style={{
                      ...textStyle("label", "semibold"),
                      color: d.okText,
                      textAlign: align,
                    }}
                  >
                    {areaAutoFilled
                      ? t("areaAutoFilledFromLocation")
                      : t("locationCapturedTapRefresh")}
                  </Text>
                  <Text
                    style={{
                      ...textStyle("caption", "regular", "mono"),
                      color: d.okText,
                      marginTop: 4,
                      textAlign: align,
                    }}
                  >
                    {coords.latitude.toFixed(5)}, {coords.longitude.toFixed(5)}
                  </Text>
                </View>
                <Pressable
                  onPress={captureLocation}
                  disabled={locating}
                  hitSlop={8}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.refreshButton,
                    { opacity: locating ? 0.5 : pressed ? 0.7 : 1 },
                  ]}
                >
                  {locating ? (
                    <ActivityIndicator color={d.teal} size="small" />
                  ) : (
                    <Icon symbol="refresh" size="medium" color={d.teal} />
                  )}
                </Pressable>
              </View>
            ) : (
              <LargeButton
                premium
                variant="outline"
                height={58}
                label={
                  locating
                    ? t("gettingLocation")
                    : t("useMyCurrentLocationRecommended")
                }
                onPress={captureLocation}
                disabled={locating}
                icon={
                  locating ? (
                    <ActivityIndicator color={d.ink} />
                  ) : (
                    <Icon symbol="myLocation" size="medium" color="#C62835" />
                  )
                }
                style={styles.locationButton}
              />
            )}
            <View style={styles.orDivider}>
              <View
                style={[styles.orLine, { backgroundColor: d.borderSoft }]}
              />
              <Text
                style={{
                  ...textStyle("caption", "semibold"),
                  color: d.muted,
                  marginHorizontal: 12,
                }}
              >
                {t("orDividerLabel")}
              </Text>
              <View
                style={[styles.orLine, { backgroundColor: d.borderSoft }]}
              />
            </View>
            <View style={styles.field}>
              {pickerLabel(t("provinceLabel"))}
              <View style={styles.dropdownShell}>
                <Dropdown
                  premium
                  compact
                  label={t("provinceLabel")}
                  value={form.province || null}
                  options={provinceList}
                  onSelect={(v) => {
                    setAreaAutoFilled(false);
                    setForm({ ...form, province: v, district: "" });
                  }}
                />
              </View>
            </View>
            <View>
              {pickerLabel(t("districtCityLabel"))}
              <View style={styles.dropdownShell}>
                <Dropdown
                  premium
                  compact
                  label={t("districtCityLabel")}
                  value={form.district || null}
                  options={
                    form.province ? (locations[form.province] ?? []) : []
                  }
                  onSelect={(v) => {
                    setAreaAutoFilled(false);
                    setForm({ ...form, district: v });
                  }}
                  disabled={!form.province}
                />
              </View>
            </View>
          </Card>
        </Animated.View>

        <Animated.View style={enter(actions)}>
          <View style={styles.actions}>
            <LargeButton
              premium
              label={t("saveChanges")}
              onPress={save}
              disabled={saving || deleting}
              icon={
                saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Icon symbol="checkCircle" size="medium" color="#FFFFFF" />
                )
              }
              style={styles.saveButton}
            />
            <LargeButton
              premium
              label={t("cancel")}
              variant="outline"
              onPress={goBack}
              disabled={saving || deleting}
              style={styles.cancelButton}
            />
          </View>
          <Card premium tone="danger" style={styles.dangerCard}>
            <View style={[styles.dangerHeader, { flexDirection: rowDir }]}>
              <View style={styles.dangerIcon}>
                <Icon symbol="warning" size="medium" color="#C43D4B" />
              </View>
              <View style={{ flex: 1, marginHorizontal: 10 }}>
                <Text
                  style={{
                    ...textStyle("body", "bold"),
                    color: d.ink,
                    textAlign: align,
                  }}
                >
                  {t("dangerZoneSection")}
                </Text>
                <Text
                  style={{
                    ...textStyle("caption"),
                    color: d.muted,
                    marginTop: 3,
                    textAlign: align,
                  }}
                >
                  {t("deleteDonorProfileButton")}
                </Text>
              </View>
            </View>
            <Text
              style={{
                ...textStyle("bodySmall"),
                color: d.text2,
                marginTop: 13,
                marginBottom: 16,
                lineHeight: 20,
                textAlign: align,
              }}
            >
              {t("deleteDonorProfileBody")}
            </Text>
            <LargeButton
              premium
              label={t("deleteDonorProfileButton")}
              variant="red"
              height={50}
              onPress={deleteProfile}
              disabled={deleting || saving}
              icon={
                deleting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Icon symbol="deleteForever" size="medium" color="#FFFFFF" />
                )
              }
            />
          </Card>
        </Animated.View>
      </KeyboardFormView>
    </View>
  );
}

export default function EditProfile() {
  return (
    <RequireAuth>
      <RequireMode mode="donor">
        <EditProfileScreen />
      </RequireMode>
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  hero: {
    borderWidth: 1,
    borderRadius: 30,
    padding: 16,
    overflow: "hidden",
    marginBottom: 20,
    shadowColor: "#7B1E2B",
    shadowOpacity: 0.07,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 7 },
    elevation: 3,
  },
  heroOrb: {
    position: "absolute",
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: "#C62835",
    opacity: 0.045,
    top: -105,
    right: -45,
  },
  heroTop: { alignItems: "center", paddingBottom: 15 },
  heroMark: {
    width: 57,
    height: 57,
    borderRadius: 18,
    backgroundColor: "#FCEBEC",
    alignItems: "center",
    justifyContent: "center",
  },
  verifiedBadge: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: "#169B78",
    alignItems: "center",
    justifyContent: "center",
  },
  heroFooter: {
    borderTopWidth: 1,
    paddingTop: 12,
    alignItems: "center",
    gap: 7,
  },
  heroDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#C62835" },
  heroDivider: {
    width: 1,
    height: 14,
    backgroundColor: "#D8DDE3",
    marginHorizontal: 4,
  },
  sectionHeading: {
    alignItems: "center",
    gap: 10,
    marginBottom: 9,
    paddingHorizontal: 2,
  },
  sectionIcon: {
    width: 39,
    height: 39,
    borderRadius: 13,
    backgroundColor: "#FCEBEC",
    alignItems: "center",
    justifyContent: "center",
  },
  premiumCard: {
    padding: 18,
    borderRadius: 30,
    borderWidth: 1,
    borderColor: "#F0D5DA",
    shadowColor: "#172033",
    shadowOpacity: 0.055,
    shadowRadius: 13,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  field: { marginBottom: 17 },
  dropdownShell: { borderRadius: 28, overflow: "hidden" },
  locationIntro: { alignItems: "center", marginBottom: 13 },
  locationIcon: {
    width: 39,
    height: 39,
    borderRadius: 13,
    backgroundColor: "#E7F5F2",
    alignItems: "center",
    justifyContent: "center",
  },
  locBox: {
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 17,
    paddingHorizontal: 11,
    paddingVertical: 11,
  },
  locationCheck: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "#FFFFFFAA",
    alignItems: "center",
    justifyContent: "center",
  },
  refreshButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  locationButton: { borderRadius: 30 },
  orDivider: { flexDirection: "row", alignItems: "center", marginVertical: 17 },
  orLine: { flex: 1, height: 1 },
  actions: { marginTop: 22, gap: 11 },
  saveButton: {
    borderRadius: 30,
    minHeight: 58,
    shadowColor: "#B82032",
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  cancelButton: { borderRadius: 30, minHeight: 56 },
  dangerCard: {
    padding: 18,
    marginTop: 25,
    borderRadius: 30,
    borderWidth: 1,
    borderColor: "#F0C7CB",
  },
  dangerHeader: { alignItems: "center" },
  dangerIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: "#FCEBEC",
    alignItems: "center",
    justifyContent: "center",
  },
  conversionCard: {
    alignItems: "center",
    paddingVertical: 32,
    paddingHorizontal: 22,
    borderRadius: 24,
  },
  conversionHalo: {
    width: 82,
    height: 82,
    borderRadius: 27,
    backgroundColor: "#FCEBEC",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 17,
  },
});
