// import React, { useState } from "react";
// import {
//   View,
//   Text,
//   Pressable,
//   StyleSheet,
//   ViewStyle,
//   StyleProp,
//   Animated,
//   TextInput,
//   TextInputProps,
//   ActivityIndicator,
// } from "react-native";
// import { useSafeAreaInsets } from "react-native-safe-area-context";
// import { useLanguage } from "../context/LanguageContext";
// import { useUnreadCount } from "../context/NotificationsContext";
// import { useDesign } from "../theme/redesign";
// import { F } from "../theme/fonts";
// import { cardDepth, buttonDepth } from "../theme/depth";
// import { BUTTON_RADIUS } from "../theme/tokens";
// import { LinearGradient } from "expo-linear-gradient";
// import { MaterialSymbolName } from "../theme/materialSymbolPaths";
// import SideDrawer from "./SideDrawer";
// import { useRouter } from "expo-router";
// import { useAuth } from "../context/AuthContext";
// import { useRole } from "../context/RoleContext";
// import HeaderCallButton from "./HeaderCallButton";
// import { textStyle, textScale, inputStyle } from "../theme/typography";
// import Icon from "./Icon";
// import UserAvatar from "./UserAvatar";
// import { GradientBox } from "./GradientTile";
// import BrandMark from "./BrandMark";

// // Shared building blocks for the redesigned tab / settings screens. Every
// // number here was measured from the redesign PDF (px = PDF pt / 0.75).

// export type HeaderTab = { key: string; label: string };

// /** Gradient face used on filled buttons (teal / rose gradient, fully curved, no bottom edge). */
// function ButtonFace({
//   variant,
//   radius = BUTTON_RADIUS,
// }: {
//   variant: "primary" | "red" | "dark" | string;
//   radius?: number;
// }) {
//   const d = useDesign();
//   if (variant !== "primary" && variant !== "red") return null;
//   const colors: [string, string] =
//     variant === "primary" ? [d.buttonTop, d.buttonBottom] : ["#EA5D72", d.red];
//   return (
//     <LinearGradient
//       pointerEvents="none"
//       colors={colors}
//       start={{ x: 0, y: 0 }}
//       end={{ x: 0, y: 1 }}
//       style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
//     />
//   );
// }

// /** Top bar of the tab screens: menu + title (+ right action) and optional underline tabs. */
// export function TabHeader({
//   title,
//   right,
//   tabs,
//   activeTab,
//   onTab,
//   tall,
//   showCall = true,
// }: {
//   title: string;
//   right?: React.ReactNode;
//   tabs?: HeaderTab[];
//   activeTab?: string;
//   onTab?: (key: string) => void;
//   tall?: boolean; // true when the right slot holds a 33px button
//   showCall?: boolean; // Calls History entry point (phone icon) before the right slot
// }) {
//   const d = useDesign();
//   const { isRTL } = useLanguage();
//   const rowDir = isRTL ? "row-reverse" : "row";
//   // New design: the same top bar as Home (menu / brand / call / bell / avatar), then a large
//   // page title with an optional action on the opposite side, then pill tabs.
//   return (
//     <View style={{ backgroundColor: d.canvas }}>
//       {/* <HomeHeader showBell={showCall} compact /> */}
//       <DetailHeader title={title} menu={true} />

//       {!!tabs && (
//         <View
//           style={[
//             styles.tabsRow,
//             {
//               flexDirection: rowDir,
//               paddingBottom: 6,
//               flexWrap: "wrap",
//               rowGap: 8,
//             },
//           ]}
//         >
//           {tabs.map((tab) => {
//             const on = tab.key === activeTab;
//             return (
//               <Pressable
//                 key={tab.key}
//                 onPress={() => onTab?.(tab.key)}
//                 accessibilityRole="tab"
//                 accessibilityState={{ selected: on }}
//                 style={[
//                   styles.pillTab,
//                   isRTL ? { marginLeft: 8 } : { marginRight: 8 },
//                   // on
//                   //   ? {
//                   //       backgroundColor: d.buttonBottom,
//                   //       borderBottomWidth: 3,
//                   //       borderBottomColor: d.buttonEdge,
//                   //       borderColor: d.buttonBottom,
//                   //     }
//                   //   : { backgroundColor: d.surface, borderColor: d.border },
//                   on
//                     ? {
//                         backgroundColor: d.buttonBottom,
//                         borderColor: d.buttonBottom,
//                       }
//                     : {
//                         backgroundColor: d.surface,
//                         borderColor: d.buttonBottom,
//                       },
//                 ]}
//               >
//                 {on && (
//                   <LinearGradient
//                     pointerEvents="none"
//                     colors={[d.buttonTop, d.buttonBottom]}
//                     start={{ x: 0, y: 0 }}
//                     end={{ x: 0, y: 1 }}
//                     style={[StyleSheet.absoluteFill, { borderRadius: 19 }]}
//                   />
//                 )}
//                 <Text
//                   style={[
//                     styles.tabText,
//                     {
//                       paddingBottom: 0,
//                       color: on ? "#FFFFFF" : d.muted,
//                       fontFamily: on ? F.sansSemi : F.sansMed,
//                     },
//                   ]}
//                 >
//                   {tab.label}
//                 </Text>
//               </Pressable>
//             );
//           })}
//         </View>
//       )}
//     </View>
//   );
// }

// /** 11px mono caps section label. */
// export function SectionLabel({
//   children,
//   style,
// }: {
//   children: string;
//   style?: StyleProp<ViewStyle>;
// }) {
//   const d = useDesign();
//   const { isRTL } = useLanguage();
//   return (
//     <View style={style}>
//       <Text
//         style={[
//           styles.section,
//           { color: d.muted, textAlign: isRTL ? "right" : "left" },
//         ]}
//       >
//         {children.toUpperCase()}
//       </Text>
//     </View>
//   );
// }

// /** Bordered surface: 1px border, radius 14. */
// export function Card({
//   children,
//   style,
//   tone = "default",
// }: {
//   children: React.ReactNode;
//   style?: StyleProp<ViewStyle>;
//   tone?: "default" | "danger" | "soft";
// }) {
//   const d = useDesign();
//   return (
//     <View
//       style={[
//         styles.card,
//         cardDepth(d.dark, 2),
//         {
//           backgroundColor: d.surface,
//           borderColor:
//             tone === "danger"
//               ? d.dark
//                 ? d.red + "66"
//                 : "#F1CFCB"
//               : tone === "soft"
//                 ? d.borderSoft
//                 : d.dark
//                   ? d.border
//                   : "#CDE9E1",
//         },
//         style,
//       ]}
//     >
//       {!d.dark && (
//         <LinearGradient
//           pointerEvents="none"
//           colors={["rgba(255,255,255,0.75)", "rgba(255,255,255,0)"]}
//           start={{ x: 0, y: 0 }}
//           end={{ x: 0.55, y: 0.55 }}
//           style={{
//             position: "absolute",
//             top: 0,
//             left: 0,
//             right: 0,
//             bottom: 0,
//             borderRadius: 23,
//           }}
//         />
//       )}
//       {children}
//     </View>
//   );
// }

// /** 3D tinted icon tile (soft gradient face + shadow), used for icons on cards. */
// export function IconTile({
//   children,
//   tint,
//   size = 38,
// }: {
//   children: React.ReactNode;
//   tint: string;
//   size?: number;
// }) {
//   const d = useDesign();
//   return (
//     <View
//       style={[
//         {
//           width: size,
//           height: size,
//           borderRadius: Math.round(size * 0.34),
//           alignItems: "center",
//           justifyContent: "center",
//           overflow: "hidden",
//         },
//         // cardDepth(d.dark, 1),
//       ]}
//     >
//       <LinearGradient
//         colors={[tint + (d.dark ? "40" : "22"), tint + (d.dark ? "26" : "40")]}
//         start={{ x: 0, y: 0 }}
//         end={{ x: 1, y: 1 }}
//         style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
//       />
//       {children}
//     </View>
//   );
// }

// // `letter` is the name the initial is taken from. Pass `uri` (the person's
// // profilePicture) to show their photo instead; the initial stays as the
// // placeholder / fallback. See components/UserAvatar.tsx.
// export function Avatar({
//   letter,
//   uri,
//   size = 38,
//   fontSize = 14,
// }: {
//   letter: string;
//   uri?: string | null;
//   size?: number;
//   fontSize?: number;
// }) {
//   return <UserAvatar name={letter} uri={uri} size={size} fontSize={fontSize} />;
// }

// /** Small tinted blood-group tag, e.g. "O+". */
// export function BloodTag({ group, big }: { group: string; big?: boolean }) {
//   const d = useDesign();
//   return (
//     <View
//       style={{
//         backgroundColor: d.redTint,
//         borderColor: d.dark ? d.red + "66" : "#F6C5CD",
//         borderWidth: 1,
//         borderRadius: 999,
//         paddingHorizontal: big ? 14 : 10,
//         height: big ? 34 : 28,
//         alignItems: "center",
//         justifyContent: "center",
//       }}
//     >
//       <Text
//         style={{
//           ...(big
//             ? textStyle("button", "semibold", "mono")
//             : textStyle("label", "semibold", "mono")),
//           color: d.red,
//         }}
//       >
//         {group}
//       </Text>
//     </View>
//   );
// }

// /** Status pill with icon + label. */
// export function StatusPill({
//   kind,
//   icon,
//   label,
//   plain,
// }: {
//   kind: "ok" | "warn" | "neutral";
//   icon: MaterialSymbolName;
//   label: string;
//   plain?: boolean;
// }) {
//   const d = useDesign();
//   const c =
//     kind === "neutral"
//       ? { bg: d.segment, br: d.border, ic: "#6B7680", tx: d.text2 }
//       : kind === "ok"
//         ? { bg: d.okBg, br: d.okBorder, ic: d.okIcon, tx: d.okText }
//         : {
//             bg: d.warnBg,
//             br: d.warnBorder,
//             ic: d.warnIcon,
//             tx: d.dark ? d.warnText : "#7A4E06",
//           };
//   return (
//     <View
//       style={[
//         styles.pill,
//         plain
//           ? {
//               borderColor: "transparent",
//               backgroundColor: "transparent",
//               paddingHorizontal: 0,
//             }
//           : { backgroundColor: c.bg, borderColor: c.br },
//       ]}
//     >
//       <Icon symbol={icon} size={14} color={c.ic} />
//       <Text style={[styles.pillText, { color: c.tx }]}>{label}</Text>
//     </View>
//   );
// }

// type BtnVariant = "primary" | "outline" | "dark" | "dangerOutline" | "red";
// /** Compact action button (height 36 by default). */
// export function SmallButton({
//   label,
//   onPress,
//   variant = "outline",
//   icon,
//   iconColor,
//   flex,
//   height = 40,
//   disabled,
//   style,
//   ink,
//   loading,
// }: {
//   label: string;
//   onPress?: () => void;
//   variant?: BtnVariant;
//   /** Shows a spinner before the label and disables the button; keeps full opacity so the state reads clearly. */
//   loading?: boolean;
//   ink?: boolean; // outline label in full ink colour (settings buttons)
//   icon?: MaterialSymbolName;
//   iconColor?: string;
//   flex?: boolean;
//   height?: number;
//   disabled?: boolean;
//   style?: StyleProp<ViewStyle>;
// }) {
//   const d = useDesign();
//   const base: ViewStyle =
//     variant === "primary"
//       ? { backgroundColor: d.buttonBottom }
//       : variant === "dark"
//         ? { backgroundColor: d.dark ? d.ink : "#101418" }
//         : variant === "red"
//           ? { backgroundColor: d.red }
//           : variant === "dangerOutline"
//             ? {
//                 backgroundColor: d.dark ? "#2A1519" : "#FDECEF",
//                 borderWidth: 1,
//                 borderColor: d.dark ? d.red + "66" : "#F6C5CD",
//               }
//             : {
//                 backgroundColor: d.surface,
//                 borderWidth: 1,
//                 borderColor: d.border,
//               };
//   const color =
//     variant === "primary" || variant === "red"
//       ? "#FFFFFF"
//       : variant === "dark"
//         ? d.dark
//           ? d.surface
//           : "#FFFFFF"
//         : variant === "dangerOutline"
//           ? d.red
//           : d.dark
//             ? d.ink
//             : d.text2;
//   return (
//     <Pressable
//       onPress={onPress}
//       disabled={disabled || loading}
//       hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
//       accessibilityRole="button"
//       accessibilityLabel={label}
//       accessibilityState={{
//         disabled: !!(disabled || loading),
//         busy: !!loading,
//       }}
//       style={({ pressed }) => [
//         styles.btn,
//         { height, opacity: loading ? 1 : disabled ? 0.5 : 1 },
//         flex && { flex: 1 },
//         base,
//         // 3D: filled buttons get a darker ledge that sinks when pressed; outline buttons just dim.
//         variant === "primary" || variant === "red" || variant === "dark"
//           ? buttonDepth(
//               String((base as any).backgroundColor),
//               pressed && !disabled && !loading,
//               3,
//             )
//           : { opacity: pressed ? 0.85 : loading ? 1 : disabled ? 0.5 : 1 },
//         style,
//       ]}
//     >
//       <ButtonFace variant={variant} />
//       {loading && (
//         <View style={{ marginHorizontal: 7 }}>
//           <ActivityIndicator
//             size="small"
//             color={ink || variant === "outline" ? d.ink : color}
//           />
//         </View>
//       )}
//       {icon && !loading && (
//         <View style={{ marginRight: 7 }}>
//           <Icon symbol={icon} size="small" color={iconColor ?? color} />
//         </View>
//       )}
//       <Text
//         style={{
//           ...textStyle("label", "semibold"),
//           color: ink || (icon && variant === "outline") ? d.ink : color,
//         }}
//       >
//         {label}
//       </Text>
//     </Pressable>
//   );
// }

// /** 52x28 toggle (teal on / #C7CDD3 off, 22px white knob). */
// export function Toggle({
//   value,
//   onChange,
//   disabled,
// }: {
//   value: boolean;
//   onChange: (v: boolean) => void;
//   disabled?: boolean;
// }) {
//   const d = useDesign();
//   const x = React.useRef(new Animated.Value(value ? 1 : 0)).current;
//   React.useEffect(() => {
//     Animated.timing(x, {
//       toValue: value ? 1 : 0,
//       duration: 140,
//       useNativeDriver: false,
//     }).start();
//   }, [value]);
//   const left = x.interpolate({ inputRange: [0, 1], outputRange: [3, 27] });
//   return (
//     <Pressable
//       onPress={() => !disabled && onChange(!value)}
//       accessibilityRole="switch"
//       accessibilityState={{ checked: value, disabled }}
//       hitSlop={6}
//       style={[
//         styles.switchTrack,
//         {
//           backgroundColor: value ? d.teal : d.dark ? d.border : "#C7CDD3",
//           opacity: disabled ? 0.6 : 1,
//         },
//       ]}
//     >
//       <Animated.View style={[styles.switchKnob, { left }]} />
//     </Pressable>
//   );
// }

// /** Labelled 49px form field (optional +92 style prefix), used by the settings cards. */
// export function FormField({
//   label,
//   prefix,
//   style,
//   error,
//   ...rest
// }: TextInputProps & { label: string; prefix?: string; error?: string }) {
//   const d = useDesign();
//   const { isRTL } = useLanguage();
//   const [focused, setFocused] = useState(false);
//   return (
//     <View>
//       <Text
//         style={[
//           styles.fieldLabel,
//           { color: d.ink, textAlign: isRTL ? "right" : "left" },
//         ]}
//       >
//         {label}
//       </Text>
//       <View
//         style={[
//           styles.field,
//           {
//             borderColor: error ? d.red : focused ? d.teal : d.border,
//             backgroundColor: d.surface,
//             flexDirection: isRTL ? "row-reverse" : "row",
//           },
//         ]}
//       >
//         {!!prefix && (
//           <>
//             <Text
//               style={{ ...textStyle("body", "medium", "mono"), color: d.text2 }}
//             >
//               {prefix}
//             </Text>
//             <View
//               style={{
//                 width: 1,
//                 height: 20,
//                 backgroundColor: d.borderSoft,
//                 marginHorizontal: 10,
//               }}
//             />
//           </>
//         )}
//         <TextInput
//           placeholderTextColor={d.muted}
//           onFocus={() => setFocused(true)}
//           onBlur={() => setFocused(false)}
//           style={[
//             {
//               flex: 1,
//               height: "100%",
//               ...inputStyle("body"),
//               color: d.ink,
//               padding: 0,
//               textAlign: isRTL ? "right" : "left",
//             },
//             style,
//           ]}
//           {...rest}
//         />
//       </View>
//       {!!error && (
//         <Text
//           style={{
//             ...textStyle("bodySmall"),
//             color: d.red,
//             marginTop: 4,
//             textAlign: isRTL ? "right" : "left",
//           }}
//         >
//           {error}
//         </Text>
//       )}
//     </View>
//   );
// }

// /** Row divider inside a Card. */
// export function Divider() {
//   const d = useDesign();
//   return <View style={{ height: 1, backgroundColor: d.divider }} />;
// }

// /**
//  * Header of the two Home dashboards (screens 11 / 11b / 12): menu, brand name
//  * with the active-role line under it ("DONOR MODE" in teal, "SEEKER MODE" in
//  * red), a bell with an unread count and the account avatar.
//  */
// /**
//  * Home top bar. `compact` is the dashboard variant from the design: brand tile + name (tap opens the
//  * side menu), the bell and the avatar - no menu / call buttons or role line.
//  */
// export function HomeHeader({
//   showBell = true,
//   compact = false,
// }: {
//   showBell?: boolean;
//   compact?: boolean;
// }) {
//   const d = useDesign();
//   const insets = useSafeAreaInsets();
//   const router = useRouter();
//   const { user } = useAuth();
//   const { role } = useRole();
//   const { t, isRTL } = useLanguage();
//   const unreadCount = useUnreadCount();
//   const [open, setOpen] = useState(false);
//   const isSeeker = role === "seeker";
//   const roleColor = isSeeker ? d.red : d.teal;
//   const roleLabel = isSeeker ? t("seekerModeLabel") : t("donorModeLabel");
//   const rowDir = isRTL ? "row-reverse" : "row";
//   const round = [
//     styles.roundBtn,
//     cardDepth(d.dark, 1),
//     { backgroundColor: d.surface, borderColor: d.border },
//   ];
//   if (compact) {
//     return (
//       <View style={{ backgroundColor: d.canvas, paddingTop: insets.top }}>
//         <View style={[styles.homeRow, { flexDirection: rowDir }]}>
//           <Pressable
//             onPress={() => setOpen(true)}
//             accessibilityRole="button"
//             accessibilityLabel="Menu"
//             hitSlop={8}
//             style={{ flex: 1, flexDirection: rowDir, alignItems: "center" }}
//           >
//             <GradientBox size={40} radius={13} colors={["#D3F3EC", "#F1FAF7"]}>
//               <BrandMark size={28} />
//             </GradientBox>
//             <Text
//               numberOfLines={1}
//               adjustsFontSizeToFit
//               minimumFontScale={0.8}
//               accessibilityRole="header"
//               style={[
//                 styles.homeBrand,
//                 { color: d.ink, flexShrink: 1 },
//                 isRTL ? { marginRight: 10 } : { marginLeft: 10 },
//               ]}
//             >
//               Blood Donation
//             </Text>
//           </Pressable>
//           {showBell && (
//             <Pressable
//               onPress={() => router.push("/(tabs)/alerts")}
//               hitSlop={8}
//               accessibilityRole="button"
//               accessibilityLabel="Notifications"
//               style={[
//                 styles.squareBtn,
//                 cardDepth(d.dark, 1),
//                 { backgroundColor: d.surface, borderColor: d.border },
//                 isRTL ? { marginLeft: 10 } : { marginRight: 10 },
//               ]}
//             >
//               <Icon symbol="notifications" size="medium" tone="primary" />
//               {unreadCount > 0 && (
//                 <View
//                   style={[
//                     styles.bellBadge,
//                     { backgroundColor: d.red, borderColor: d.canvas },
//                   ]}
//                 >
//                   <Text style={styles.bellBadgeText}>
//                     {unreadCount > 9 ? "9+" : unreadCount}
//                   </Text>
//                 </View>
//               )}
//             </Pressable>
//           )}
//           <Pressable
//             onPress={() => router.push("/(tabs)/profile")}
//             accessibilityRole="button"
//             accessibilityLabel="Profile"
//           >
//             <UserAvatar
//               user={user}
//               size={42}
//               fontSize={16}
//               backgroundColor="#6E7BE8"
//               textColor="#FFFFFF"
//             />
//           </Pressable>
//         </View>
//         <SideDrawer visible={open} onClose={() => setOpen(false)} />
//       </View>
//     );
//   }
//   return (
//     <View style={{ backgroundColor: d.canvas, paddingTop: insets.top }}>
//       <View style={[styles.homeRow, { flexDirection: rowDir }]}>
//         <Pressable
//           onPress={() => setOpen(true)}
//           hitSlop={10}
//           accessibilityRole="button"
//           accessibilityLabel="Menu"
//           style={round}
//         >
//           <Icon symbol="menu" size="medium" tone="primary" />
//         </Pressable>
//         <View
//           style={[
//             { flex: 1, flexDirection: rowDir, alignItems: "center" },
//             isRTL ? { marginRight: 8 } : { marginLeft: 8 },
//           ]}
//         >
//           <GradientBox size={38} radius={12} colors={["#D3F3EC", "#F1FAF7"]}>
//             <BrandMark size={28} />
//           </GradientBox>
//           <View
//             style={[
//               { flex: 1 },
//               isRTL ? { marginRight: 8 } : { marginLeft: 8 },
//             ]}
//           >
//             <Text
//               numberOfLines={1}
//               adjustsFontSizeToFit
//               minimumFontScale={0.8}
//               accessibilityRole="header"
//               style={[
//                 styles.homeBrand,
//                 { color: d.ink, textAlign: isRTL ? "right" : "left" },
//               ]}
//             >
//               Blood Donation
//             </Text>
//             <Text
//               style={[
//                 styles.homeRole,
//                 { color: roleColor, textAlign: isRTL ? "right" : "left" },
//               ]}
//             >
//               {roleLabel.toUpperCase()}
//             </Text>
//           </View>
//         </View>
//         {showBell && (
//           <HeaderCallButton
//             color={d.ink}
//             style={[round, isRTL ? { marginLeft: 6 } : { marginRight: 6 }]}
//           />
//         )}
//         {showBell && (
//           <Pressable
//             onPress={() => router.push("/(tabs)/alerts")}
//             hitSlop={8}
//             accessibilityRole="button"
//             accessibilityLabel="Notifications"
//             style={[round, isRTL ? { marginLeft: 6 } : { marginRight: 6 }]}
//           >
//             <Icon symbol="notifications" size="medium" tone="primary" />
//             {unreadCount > 0 && (
//               <View
//                 style={[
//                   styles.bellBadge,
//                   { backgroundColor: d.red, borderColor: d.canvas },
//                 ]}
//               >
//                 <Text style={styles.bellBadgeText}>
//                   {unreadCount > 9 ? "9+" : unreadCount}
//                 </Text>
//               </View>
//             )}
//           </Pressable>
//         )}
//         <Pressable
//           onPress={() => router.push("/(tabs)/profile")}
//           accessibilityRole="button"
//           accessibilityLabel="Profile"
//         >
//           <UserAvatar
//             user={user}
//             size={38}
//             fontSize={14}
//             backgroundColor={d.dark ? "#8FE3CB" : "#BFEBE0"}
//             textColor={d.dark ? "#06402F" : d.teal}
//           />
//         </Pressable>
//       </View>
//       <SideDrawer visible={open} onClose={() => setOpen(false)} />
//     </View>
//   );
// }

// /** Full-width 50px action button (Register as a donor, Find donors, ...). */
// export function LargeButton({
//   label,
//   onPress,
//   variant = "primary",
//   icon,
//   height = 50,
//   disabled,
//   loading,
//   style,
// }: {
//   label: string;
//   onPress?: () => void;
//   variant?: "primary" | "red" | "outline";
//   icon?: React.ReactNode;
//   height?: number;
//   disabled?: boolean;
//   /** Shows a spinner in place of the icon and blocks presses; the label is kept. */
//   loading?: boolean;
//   style?: StyleProp<ViewStyle>;
// }) {
//   const d = useDesign();
//   const bg =
//     variant === "primary"
//       ? d.buttonBottom
//       : variant === "red"
//         ? d.red
//         : "transparent";
//   const color = variant === "outline" ? d.ink : "#FFFFFF";
//   return (
//     <Pressable
//       onPress={loading ? undefined : onPress}
//       disabled={disabled || loading}
//       accessibilityRole="button"
//       accessibilityState={{
//         disabled: !!(disabled || loading),
//         busy: !!loading,
//       }}
//       style={({ pressed }) => [
//         styles.largeBtn,
//         { height, backgroundColor: bg, opacity: disabled ? 0.5 : 1 },
//         variant === "outline"
//           ? {
//               borderWidth: 1,
//               borderColor: d.border,
//               backgroundColor: d.surface,
//               opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
//             }
//           : buttonDepth(bg, pressed && !disabled, 4),
//         style,
//       ]}
//     >
//       <ButtonFace variant={variant} radius={BUTTON_RADIUS} />
//       {loading ? (
//         <ActivityIndicator
//           size="small"
//           color={color}
//           style={{ marginRight: 9 }}
//         />
//       ) : icon ? (
//         <View style={{ marginRight: 9 }}>{icon}</View>
//       ) : null}
//       <Text
//         numberOfLines={1}
//         style={{ ...textStyle("bodyLarge", "semibold"), color, flexShrink: 1 }}
//       >
//         {label}
//       </Text>
//     </Pressable>
//   );
// }

// /**
//  * Header of the pushed detail screens (Digital donor card, Our heroes,
//  * Reviews, Directories, Blood banks...): back arrow, title with an optional
//  * muted subtitle underneath, and an optional right-hand action.
//  */
// export function DetailHeader({
//   title,
//   subtitle,
//   onBack,
//   right,
//   flat,
//   menu,
// }: {
//   title: string;
//   subtitle?: string;
//   onBack: () => void;
//   menu?: boolean; // hamburger (opens the side drawer) instead of the back arrow
//   right?: React.ReactNode;
//   flat?: boolean; // no bottom border (when something sits directly underneath in the same bar)
// }) {
//   const d = useDesign();
//   const insets = useSafeAreaInsets();
//   const { isRTL } = useLanguage();
//   const align = isRTL ? "right" : "left";
//   const [drawer, setDrawer] = useState(false);
//   return (
//     <View style={{ backgroundColor: d.canvas, paddingTop: insets.top }}>
//       <LinearGradient
//         pointerEvents="none"
//         colors={[d.glow, d.canvas]}
//         start={{ x: 1, y: 0 }}
//         end={{ x: 0.4, y: 1 }}
//         style={{
//           position: "absolute",
//           top: 0,
//           left: 0,
//           right: 0,
//           height: insets.top + 110,
//         }}
//       />
//       <View
//         style={[
//           styles.detailRow,
//           {
//             flexDirection: isRTL ? "row-reverse" : "row",
//             minHeight: subtitle ? 62 : 56,
//           },
//         ]}
//       >
//         <Pressable
//           onPress={menu ? () => setDrawer(true) : onBack}
//           hitSlop={12}
//           accessibilityRole="button"
//           accessibilityLabel={menu ? "Menu" : "Back"}
//           style={[
//             styles.roundBtn,
//             cardDepth(d.dark, 1),
//             { backgroundColor: d.surface, borderColor: d.border },
//           ]}
//         >
//           <View
//             style={!menu && isRTL ? { transform: [{ scaleX: -1 }] } : undefined}
//           >
//             <Icon
//               symbol={menu ? "menu" : "arrowBack"}
//               size="medium"
//               tone="primary"
//             />
//           </View>
//         </Pressable>
//         <View
//           style={[
//             { flex: 1 },
//             isRTL ? { marginRight: 14 } : { marginLeft: 14 },
//           ]}
//         >
//           <Text
//             numberOfLines={1}
//             accessibilityRole="header"
//             style={[styles.detailTitle, { color: d.ink, textAlign: align }]}
//           >
//             {title}
//           </Text>
//           {!!subtitle && (
//             <Text
//               numberOfLines={1}
//               style={[styles.detailSub, { color: d.muted, textAlign: align }]}
//             >
//               {subtitle}
//             </Text>
//           )}
//         </View>
//         {right}
//       </View>
//       {menu && <SideDrawer visible={drawer} onClose={() => setDrawer(false)} />}
//     </View>
//   );
// }

// const styles = StyleSheet.create({
//   detailRow: { alignItems: "center", paddingHorizontal: 16 },
//   detailTitle: { ...textStyle("h3"), fontSize: 20, lineHeight: 26 },
//   detailSub: { ...textStyle("label", "regular"), marginTop: 1 },
//   homeRow: {
//     alignItems: "center",
//     paddingHorizontal: 16,
//     minHeight: 60,
//     paddingBottom: 6,
//   },
//   squareBtn: {
//     width: 44,
//     height: 44,
//     borderRadius: 14,
//     borderWidth: 1,
//     alignItems: "center",
//     justifyContent: "center",
//   },
//   roundBtn: {
//     width: 38,
//     height: 38,
//     borderRadius: 19,
//     borderWidth: 1,
//     alignItems: "center",
//     justifyContent: "center",
//   },
//   brandTile: {
//     width: 38,
//     height: 38,
//     borderRadius: 12,
//     alignItems: "center",
//     justifyContent: "center",
//     overflow: "hidden",
//   },
//   homeBrand: { ...textStyle("bodyLarge", "semibold") },
//   homeRole: { ...textStyle("bodySmall", "semibold"), fontSize: 10 },
//   homeAvatar: {
//     width: 32,
//     height: 32,
//     borderRadius: 16,
//     alignItems: "center",
//     justifyContent: "center",
//   },
//   bellBadge: {
//     position: "absolute",
//     top: -6,
//     right: -8,
//     minWidth: 18,
//     height: 18,
//     borderRadius: 9,
//     borderWidth: 1.5,
//     alignItems: "center",
//     justifyContent: "center",
//     paddingHorizontal: 3,
//   },
//   bellBadgeText: {
//     color: "#FFFFFF",
//     fontSize: 10,
//     lineHeight: 13,
//     fontFamily: F.sansSemi,
//   },
//   largeBtn: {
//     borderRadius: BUTTON_RADIUS,
//     height: 54,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     paddingHorizontal: 16,
//   },
//   titleRow: { alignItems: "center", paddingHorizontal: 16 },
//   title: { flex: 1, ...textStyle("h1"), fontSize: 22, lineHeight: 30 },
//   pillTab: {
//     height: 38,
//     minWidth: 64,
//     paddingHorizontal: 16,
//     borderRadius: 19,
//     borderWidth: 1,
//     alignItems: "center",
//     justifyContent: "center",
//     overflow: "hidden",
//   },
//   menuDot: {
//     position: "absolute",
//     top: -1,
//     right: -2,
//     width: 9,
//     height: 9,
//     borderRadius: 5,
//     borderWidth: 1.5,
//   },
//   tabsRow: { paddingHorizontal: 16, marginTop: 8 },
//   tab: { paddingTop: 0 },
//   tabText: { ...textScale("body"), paddingBottom: 6 },
//   tabLine: { height: 2, borderRadius: 1 },
//   section: { ...textStyle("bodySmall", "semibold", "mono") },
//   card: { borderWidth: 1, borderRadius: 24 },
//   pill: {
//     flexDirection: "row",
//     alignItems: "center",
//     borderWidth: 1,
//     borderRadius: 999,
//     height: 28,
//     paddingHorizontal: 10,
//   },
//   pillText: { ...textStyle("bodySmall", "semibold"), marginLeft: 4 },
//   btn: {
//     borderRadius: BUTTON_RADIUS,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     paddingHorizontal: 16,
//   },
//   fieldLabel: { ...textStyle("label", "semibold"), marginBottom: 5 },
//   field: {
//     height: 54,
//     borderWidth: 1,
//     borderRadius: 14,
//     alignItems: "center",
//     paddingHorizontal: 14,
//   },
//   switchTrack: { width: 52, height: 28, borderRadius: 14 },
//   switchKnob: {
//     position: "absolute",
//     top: 3,
//     width: 22,
//     height: 22,
//     borderRadius: 11,
//     backgroundColor: "#FFFFFF",
//   },
// });

import React, { useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ViewStyle,
  StyleProp,
  Animated,
  TextInput,
  TextInputProps,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLanguage } from "../context/LanguageContext";
import { useUnreadCount } from "../context/NotificationsContext";
import { useDesign } from "../theme/redesign";
import { F } from "../theme/fonts";
import { cardDepth, buttonDepth } from "../theme/depth";
import { BUTTON_RADIUS } from "../theme/tokens";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialSymbolName } from "../theme/materialSymbolPaths";
import SideDrawer from "./SideDrawer";
import { useRouter } from "expo-router";
import { useAuth } from "../context/AuthContext";
import { useRole } from "../context/RoleContext";
import HeaderCallButton from "./HeaderCallButton";
import { textStyle, textScale, inputStyle } from "../theme/typography";
import Icon from "./Icon";
import UserAvatar from "./UserAvatar";
import { GradientBox } from "./GradientTile";
import BrandMark from "./BrandMark";

// Shared building blocks for the redesigned tab / settings screens. Every
// number here was measured from the redesign PDF (px = PDF pt / 0.75).

export type HeaderTab = { key: string; label: string };

/** Gradient face used on filled buttons (teal / rose gradient, fully curved, no bottom edge). */
function ButtonFace({
  variant,
  radius = BUTTON_RADIUS,
}: {
  variant: "primary" | "red" | "dark" | string;
  radius?: number;
}) {
  const d = useDesign();
  if (variant !== "primary" && variant !== "red") return null;
  const colors: [string, string] =
    variant === "primary" ? [d.buttonTop, d.buttonBottom] : ["#EA5D72", d.red];
  return (
    <LinearGradient
      pointerEvents="none"
      colors={colors}
      start={{ x: 0, y: 0 }}
      end={{ x: 0, y: 1 }}
      style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
    />
  );
}

/** Top bar of the tab screens: menu + title (+ right action) and optional underline tabs. */
export function TabHeader({
  title,
  right,
  tabs,
  activeTab,
  onTab,
  tall,
  showCall = true,
}: {
  title: string;
  right?: React.ReactNode;
  tabs?: HeaderTab[];
  activeTab?: string;
  onTab?: (key: string) => void;
  tall?: boolean; // true when the right slot holds a 33px button
  showCall?: boolean; // Calls History entry point (phone icon) before the right slot
}) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const rowDir = isRTL ? "row-reverse" : "row";
  // New design: the same top bar as Home (menu / brand / call / bell / avatar), then a large
  // page title with an optional action on the opposite side, then pill tabs.
  return (
    <View style={{ backgroundColor: d.canvas }}>
      {/* <HomeHeader showBell={showCall} compact /> */}
      <DetailHeader title={title} menu={true} />

      {!!tabs && (
        <View
          style={[
            styles.tabsRow,
            {
              flexDirection: rowDir,
              paddingBottom: 6,
              flexWrap: "wrap",
              rowGap: 8,
            },
          ]}
        >
          {tabs.map((tab) => {
            const on = tab.key === activeTab;
            return (
              <Pressable
                key={tab.key}
                onPress={() => onTab?.(tab.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={[
                  styles.pillTab,
                  isRTL ? { marginLeft: 8 } : { marginRight: 8 },
                  // on
                  //   ? {
                  //       backgroundColor: d.buttonBottom,
                  //       borderBottomWidth: 3,
                  //       borderBottomColor: d.buttonEdge,
                  //       borderColor: d.buttonBottom,
                  //     }
                  //   : { backgroundColor: d.surface, borderColor: d.border },
                  on
                    ? {
                        backgroundColor: d.buttonBottom,
                        borderColor: d.buttonBottom,
                      }
                    : {
                        backgroundColor: d.surface,
                        borderColor: d.buttonBottom,
                      },
                ]}
              >
                {on && (
                  <LinearGradient
                    pointerEvents="none"
                    colors={[d.buttonTop, d.buttonBottom]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 0, y: 1 }}
                    style={[StyleSheet.absoluteFill, { borderRadius: 19 }]}
                  />
                )}
                <Text
                  style={[
                    styles.tabText,
                    {
                      paddingBottom: 0,
                      color: on ? "#FFFFFF" : d.muted,
                      fontFamily: on ? F.sansSemi : F.sansMed,
                    },
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

/** 11px mono caps section label. */
export function SectionLabel({
  children,
  style,
}: {
  children: string;
  style?: StyleProp<ViewStyle>;
}) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  return (
    <View style={style}>
      <Text
        style={[
          styles.section,

          { color: d.ink, textAlign: isRTL ? "right" : "left" },
        ]}
      >
        {children.toUpperCase()}
      </Text>
    </View>
  );
}

/** Bordered surface: 1px border, radius 14. */
export function Card({
  children,
  style,
  tone = "default",
  premium = false,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: "default" | "danger" | "soft";
  /** Opt-in elevated surface for the donor profile and other premium forms. */
  premium?: boolean;
}) {
  const d = useDesign();
  return (
    <View
      style={[
        styles.card,
        cardDepth(d.dark, 2),
        {
          backgroundColor: premium && !d.dark ? "#FFFAFA" : d.surface,
          borderRadius: premium ? 30 : 24,
          overflow: premium ? "hidden" : "visible",
          borderWidth: premium ? 1.2 : 1,
          borderColor:
            tone === "danger"
              ? d.dark
                ? d.red + "66"
                : "#F1CFCB"
              : tone === "soft"
                ? d.borderSoft
                : premium
                  ? d.dark
                    ? d.border
                    : "#F0D5DA"
                  : d.dark
                    ? d.border
                    : "#CDE9E1",
        },
        style,
      ]}
    >
      {!d.dark && (
        <LinearGradient
          pointerEvents="none"
          colors={["rgba(255,255,255,0.75)", "rgba(255,255,255,0)"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.55, y: 0.55 }}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            borderRadius: premium ? 30 : 23,
          }}
        />
      )}
      {children}
    </View>
  );
}

/** 3D tinted icon tile (soft gradient face + shadow), used for icons on cards. */
export function IconTile({
  children,
  tint,
  size = 38,
}: {
  children: React.ReactNode;
  tint: string;
  size?: number;
}) {
  const d = useDesign();
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.34),
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        },
        // cardDepth(d.dark, 1),
      ]}
    >
      <LinearGradient
        colors={[tint + (d.dark ? "40" : "22"), tint + (d.dark ? "26" : "40")]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
      />
      {children}
    </View>
  );
}

// `letter` is the name the initial is taken from. Pass `uri` (the person's
// profilePicture) to show their photo instead; the initial stays as the
// placeholder / fallback. See components/UserAvatar.tsx.
export function Avatar({
  letter,
  uri,
  size = 38,
  fontSize = 14,
}: {
  letter: string;
  uri?: string | null;
  size?: number;
  fontSize?: number;
}) {
  return <UserAvatar name={letter} uri={uri} size={size} fontSize={fontSize} />;
}

/** Small tinted blood-group tag, e.g. "O+". */
export function BloodTag({ group, big }: { group: string; big?: boolean }) {
  const d = useDesign();
  return (
    <View
      style={{
        backgroundColor: d.redTint,
        borderColor: d.dark ? d.red + "66" : "#F6C5CD",
        borderWidth: 1,
        borderRadius: 999,
        paddingHorizontal: big ? 14 : 10,
        height: big ? 34 : 28,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text
        style={{
          ...(big
            ? textStyle("button", "semibold", "mono")
            : textStyle("label", "semibold", "mono")),
          color: d.red,
        }}
      >
        {group}
      </Text>
    </View>
  );
}

/** Status pill with icon + label. */
export function StatusPill({
  kind,
  icon,
  label,
  plain,
}: {
  kind: "ok" | "warn" | "neutral";
  icon: MaterialSymbolName;
  label: string;
  plain?: boolean;
}) {
  const d = useDesign();
  const c =
    kind === "neutral"
      ? { bg: d.segment, br: d.border, ic: "#6B7680", tx: d.text2 }
      : kind === "ok"
        ? { bg: d.okBg, br: d.okBorder, ic: d.okIcon, tx: d.okText }
        : {
            bg: d.warnBg,
            br: d.warnBorder,
            ic: d.warnIcon,
            tx: d.dark ? d.warnText : "#7A4E06",
          };
  return (
    <View
      style={[
        styles.pill,
        plain
          ? {
              borderColor: "transparent",
              backgroundColor: "transparent",
              paddingHorizontal: 0,
            }
          : { backgroundColor: c.bg, borderColor: c.br },
      ]}
    >
      <Icon symbol={icon} size={14} color={c.ic} />
      <Text style={[styles.pillText, { color: c.tx }]}>{label}</Text>
    </View>
  );
}

type BtnVariant = "primary" | "outline" | "dark" | "dangerOutline" | "red";
/** Compact action button (height 36 by default). */
export function SmallButton({
  label,
  onPress,
  variant = "outline",
  icon,
  iconColor,
  flex,
  height = 40,
  disabled,
  style,
  ink,
  loading,
}: {
  label: string;
  onPress?: () => void;
  variant?: BtnVariant;
  /** Shows a spinner before the label and disables the button; keeps full opacity so the state reads clearly. */
  loading?: boolean;
  ink?: boolean; // outline label in full ink colour (settings buttons)
  icon?: MaterialSymbolName;
  iconColor?: string;
  flex?: boolean;
  height?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const d = useDesign();
  const base: ViewStyle =
    variant === "primary"
      ? { backgroundColor: d.buttonBottom }
      : variant === "dark"
        ? { backgroundColor: d.dark ? d.ink : "#101418" }
        : variant === "red"
          ? { backgroundColor: d.red }
          : variant === "dangerOutline"
            ? {
                backgroundColor: d.dark ? "#2A1519" : "#FDECEF",
                borderWidth: 1,
                borderColor: d.dark ? d.red + "66" : "#F6C5CD",
              }
            : {
                backgroundColor: d.surface,
                borderWidth: 1,
                borderColor: d.border,
              };
  const color =
    variant === "primary" || variant === "red"
      ? "#FFFFFF"
      : variant === "dark"
        ? d.dark
          ? d.surface
          : "#FFFFFF"
        : variant === "dangerOutline"
          ? d.red
          : d.dark
            ? d.ink
            : d.text2;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{
        disabled: !!(disabled || loading),
        busy: !!loading,
      }}
      style={({ pressed }) => [
        styles.btn,
        { height, opacity: loading ? 1 : disabled ? 0.5 : 1 },
        flex && { flex: 1 },
        base,
        // 3D: filled buttons get a darker ledge that sinks when pressed; outline buttons just dim.
        variant === "primary" || variant === "red" || variant === "dark"
          ? buttonDepth(
              String((base as any).backgroundColor),
              pressed && !disabled && !loading,
              3,
            )
          : { opacity: pressed ? 0.85 : loading ? 1 : disabled ? 0.5 : 1 },
        style,
      ]}
    >
      <ButtonFace variant={variant} />
      {loading && (
        <View style={{ marginHorizontal: 7 }}>
          <ActivityIndicator
            size="small"
            color={ink || variant === "outline" ? d.ink : color}
          />
        </View>
      )}
      {icon && !loading && (
        <View style={{ marginRight: 7 }}>
          <Icon symbol={icon} size="small" color={iconColor ?? color} />
        </View>
      )}
      <Text
        style={{
          ...textStyle("label", "semibold"),
          color: ink || (icon && variant === "outline") ? d.ink : color,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** 52x28 toggle (teal on / #C7CDD3 off, 22px white knob). */
export function Toggle({
  value,
  onChange,
  disabled,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const d = useDesign();
  const x = React.useRef(new Animated.Value(value ? 1 : 0)).current;
  React.useEffect(() => {
    Animated.timing(x, {
      toValue: value ? 1 : 0,
      duration: 140,
      useNativeDriver: false,
    }).start();
  }, [value]);
  const left = x.interpolate({ inputRange: [0, 1], outputRange: [3, 27] });
  return (
    <Pressable
      onPress={() => !disabled && onChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      hitSlop={6}
      style={[
        styles.switchTrack,
        {
          backgroundColor: value ? d.teal : d.dark ? d.border : "#C7CDD3",
          opacity: disabled ? 0.6 : 1,
        },
      ]}
    >
      <Animated.View style={[styles.switchKnob, { left }]} />
    </Pressable>
  );
}

/** Labelled 49px form field (optional +92 style prefix), used by the settings cards. */
export function FormField({
  label,
  prefix,
  style,
  error,
  premium = false,
  ...rest
}: TextInputProps & {
  label: string;
  prefix?: string;
  error?: string;
  premium?: boolean;
}) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const [focused, setFocused] = useState(false);
  return (
    <View>
      <Text
        style={[
          styles.fieldLabel,
          { color: d.ink, textAlign: isRTL ? "right" : "left" },
        ]}
      >
        {label}
      </Text>
      <View
        style={[
          styles.field,
          {
            borderColor: error
              ? d.red
              : focused
                ? premium
                  ? d.red
                  : d.teal
                : premium
                  ? d.dark
                    ? d.border
                    : "#EBCBD1"
                  : d.border,
            backgroundColor: premium && !d.dark ? "#FFF8F9" : d.surface,
            borderRadius: premium ? 28 : 14,
            borderWidth: premium ? 1.35 : 1,
            height: premium ? 60 : 54,
            paddingHorizontal: premium ? 19 : 14,
            flexDirection: isRTL ? "row-reverse" : "row",
          },
        ]}
      >
        {!!prefix && (
          <>
            <Text
              style={{ ...textStyle("body", "medium", "mono"), color: d.text2 }}
            >
              {prefix}
            </Text>
            <View
              style={{
                width: 1,
                height: 20,
                backgroundColor: d.borderSoft,
                marginHorizontal: 10,
              }}
            />
          </>
        )}
        <TextInput
          placeholderTextColor={d.muted}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[
            {
              flex: 1,
              height: "100%",
              ...inputStyle("body"),
              color: d.ink,
              padding: 0,
              textAlign: isRTL ? "right" : "left",
            },
            style,
          ]}
          {...rest}
        />
      </View>
      {!!error && (
        <Text
          style={{
            ...textStyle("bodySmall"),
            color: d.red,
            marginTop: 4,
            textAlign: isRTL ? "right" : "left",
          }}
        >
          {error}
        </Text>
      )}
    </View>
  );
}

/** Row divider inside a Card. */
export function Divider() {
  const d = useDesign();
  return <View style={{ height: 1, backgroundColor: d.divider }} />;
}

/**
 * Header of the two Home dashboards (screens 11 / 11b / 12): menu, brand name
 * with the active-role line under it ("DONOR MODE" in teal, "SEEKER MODE" in
 * red), a bell with an unread count and the account avatar.
 */
/**
 * Home top bar. `compact` is the dashboard variant from the design: brand tile + name (tap opens the
 * side menu), the bell and the avatar - no menu / call buttons or role line.
 */
export function HomeHeader({
  showBell = true,
  compact = false,
}: {
  showBell?: boolean;
  compact?: boolean;
}) {
  const d = useDesign();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useAuth();
  const { role } = useRole();
  const { t, isRTL } = useLanguage();
  const unreadCount = useUnreadCount();
  const [open, setOpen] = useState(false);
  const isSeeker = role === "seeker";
  const roleColor = isSeeker ? d.red : d.teal;
  const roleLabel = isSeeker ? t("seekerModeLabel") : t("donorModeLabel");
  const rowDir = isRTL ? "row-reverse" : "row";
  const round = [
    styles.roundBtn,
    cardDepth(d.dark, 1),
    { backgroundColor: d.surface, borderColor: d.border },
  ];
  if (compact) {
    return (
      <View style={{ backgroundColor: d.canvas, paddingTop: insets.top }}>
        <View style={[styles.homeRow, { flexDirection: rowDir }]}>
          <Pressable
            onPress={() => setOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Menu"
            hitSlop={8}
            style={{ flex: 1, flexDirection: rowDir, alignItems: "center" }}
          >
            <GradientBox size={40} radius={13} colors={["#D3F3EC", "#F1FAF7"]}>
              <BrandMark size={28} />
            </GradientBox>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              accessibilityRole="header"
              style={[
                styles.homeBrand,
                { color: d.ink, flexShrink: 1 },
                isRTL ? { marginRight: 10 } : { marginLeft: 10 },
              ]}
            >
              Blood Donation
            </Text>
          </Pressable>
          {showBell && (
            <Pressable
              onPress={() => router.push("/(tabs)/alerts")}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Notifications"
              style={[
                styles.squareBtn,
                cardDepth(d.dark, 1),
                { backgroundColor: d.surface, borderColor: d.border },
                isRTL ? { marginLeft: 10 } : { marginRight: 10 },
              ]}
            >
              <Icon symbol="notifications" size="medium" tone="primary" />
              {unreadCount > 0 && (
                <View
                  style={[
                    styles.bellBadge,
                    { backgroundColor: d.red, borderColor: d.canvas },
                  ]}
                >
                  <Text style={styles.bellBadgeText}>
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </Text>
                </View>
              )}
            </Pressable>
          )}
          <Pressable
            onPress={() => router.push("/(tabs)/profile")}
            accessibilityRole="button"
            accessibilityLabel="Profile"
          >
            <UserAvatar
              user={user}
              size={42}
              fontSize={16}
              backgroundColor="#6E7BE8"
              textColor="#FFFFFF"
            />
          </Pressable>
        </View>
        <SideDrawer visible={open} onClose={() => setOpen(false)} />
      </View>
    );
  }
  return (
    <View style={{ backgroundColor: d.canvas, paddingTop: insets.top }}>
      <View style={[styles.homeRow, { flexDirection: rowDir }]}>
        <Pressable
          onPress={() => setOpen(true)}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Menu"
          style={round}
        >
          <Icon symbol="menu" size="medium" tone="primary" />
        </Pressable>
        <View
          style={[
            { flex: 1, flexDirection: rowDir, alignItems: "center" },
            isRTL ? { marginRight: 8 } : { marginLeft: 8 },
          ]}
        >
          <GradientBox size={38} radius={12} colors={["#D3F3EC", "#F1FAF7"]}>
            <BrandMark size={28} />
          </GradientBox>
          <View
            style={[
              { flex: 1 },
              isRTL ? { marginRight: 8 } : { marginLeft: 8 },
            ]}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              accessibilityRole="header"
              style={[
                styles.homeBrand,
                { color: d.ink, textAlign: isRTL ? "right" : "left" },
              ]}
            >
              Blood Donation
            </Text>
            <Text
              style={[
                styles.homeRole,
                { color: roleColor, textAlign: isRTL ? "right" : "left" },
              ]}
            >
              {roleLabel.toUpperCase()}
            </Text>
          </View>
        </View>
        {showBell && (
          <HeaderCallButton
            color={d.ink}
            style={[round, isRTL ? { marginLeft: 6 } : { marginRight: 6 }]}
          />
        )}
        {showBell && (
          <Pressable
            onPress={() => router.push("/(tabs)/alerts")}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Notifications"
            style={[round, isRTL ? { marginLeft: 6 } : { marginRight: 6 }]}
          >
            <Icon symbol="notifications" size="medium" tone="primary" />
            {unreadCount > 0 && (
              <View
                style={[
                  styles.bellBadge,
                  { backgroundColor: d.red, borderColor: d.canvas },
                ]}
              >
                <Text style={styles.bellBadgeText}>
                  {unreadCount > 9 ? "9+" : unreadCount}
                </Text>
              </View>
            )}
          </Pressable>
        )}
        <Pressable
          onPress={() => router.push("/(tabs)/profile")}
          accessibilityRole="button"
          accessibilityLabel="Profile"
        >
          <UserAvatar
            user={user}
            size={38}
            fontSize={14}
            backgroundColor={d.dark ? "#8FE3CB" : "#BFEBE0"}
            textColor={d.dark ? "#06402F" : d.teal}
          />
        </Pressable>
      </View>
      <SideDrawer visible={open} onClose={() => setOpen(false)} />
    </View>
  );
}

/** Full-width 50px action button (Register as a donor, Find donors, ...). */
export function LargeButton({
  label,
  onPress,
  variant = "primary",
  icon,
  height = 50,
  disabled,
  loading,
  style,
  premium = false,
}: {
  label: string;
  onPress?: () => void;
  variant?: "primary" | "red" | "outline";
  icon?: React.ReactNode;
  height?: number;
  disabled?: boolean;
  /** Shows a spinner in place of the icon and blocks presses; the label is kept. */
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Opt-in 30px pill-like treatment without changing existing screens. */
  premium?: boolean;
}) {
  const d = useDesign();
  const bg =
    variant === "primary"
      ? d.buttonBottom
      : variant === "red"
        ? d.red
        : "transparent";
  const color = variant === "outline" ? d.ink : "#FFFFFF";
  return (
    <Pressable
      onPress={loading ? undefined : onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{
        disabled: !!(disabled || loading),
        busy: !!loading,
      }}
      style={({ pressed }) => [
        styles.largeBtn,
        {
          height: premium ? Math.max(height, 56) : height,
          backgroundColor: bg,
          borderRadius: premium ? 30 : BUTTON_RADIUS,
          opacity: disabled ? 0.5 : 1,
        },
        variant === "outline"
          ? {
              borderWidth: 1,
              borderColor: premium ? (d.dark ? d.border : "#E8C9CF") : d.border,
              backgroundColor: premium && !d.dark ? "#FFFAFA" : d.surface,
              opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
            }
          : buttonDepth(bg, pressed && !disabled, 4),
        style,
      ]}
    >
      <ButtonFace variant={variant} radius={premium ? 30 : BUTTON_RADIUS} />
      {loading ? (
        <ActivityIndicator
          size="small"
          color={color}
          style={{ marginRight: 9 }}
        />
      ) : icon ? (
        <View style={{ marginRight: 9 }}>{icon}</View>
      ) : null}
      <Text
        numberOfLines={1}
        style={{ ...textStyle("bodyLarge", "semibold"), color, flexShrink: 1 }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Header of the pushed detail screens (Digital donor card, Our heroes,
 * Reviews, Directories, Blood banks...): back arrow, title with an optional
 * muted subtitle underneath, and an optional right-hand action.
 */
export function DetailHeader({
  title,
  subtitle,
  onBack,
  right,
  flat,
  menu,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  menu?: boolean; // hamburger (opens the side drawer) instead of the back arrow
  right?: React.ReactNode;
  flat?: boolean; // no bottom border (when something sits directly underneath in the same bar)
}) {
  const d = useDesign();
  const insets = useSafeAreaInsets();
  const { isRTL } = useLanguage();
  const align = isRTL ? "right" : "left";
  const [drawer, setDrawer] = useState(false);
  return (
    <View style={{ backgroundColor: d.canvas, paddingTop: insets.top }}>
      <LinearGradient
        pointerEvents="none"
        colors={[d.glow, d.canvas]}
        start={{ x: 1, y: 0 }}
        end={{ x: 0.4, y: 1 }}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: insets.top + 110,
        }}
      />
      <View
        style={[
          styles.detailRow,
          {
            flexDirection: isRTL ? "row-reverse" : "row",
            minHeight: subtitle ? 62 : 56,
          },
        ]}
      >
        <Pressable
          onPress={menu ? () => setDrawer(true) : onBack}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={menu ? "Menu" : "Back"}
          style={[
            styles.roundBtn,
            cardDepth(d.dark, 1),
            { backgroundColor: d.surface, borderColor: d.border },
          ]}
        >
          <View
            style={!menu && isRTL ? { transform: [{ scaleX: -1 }] } : undefined}
          >
            <Icon
              symbol={menu ? "menu" : "arrowBack"}
              size="medium"
              tone="primary"
            />
          </View>
        </Pressable>
        <View
          style={[
            { flex: 1 },
            isRTL ? { marginRight: 14 } : { marginLeft: 14 },
          ]}
        >
          <Text
            numberOfLines={1}
            accessibilityRole="header"
            style={[styles.detailTitle, { color: d.ink, textAlign: align }]}
          >
            {title}
          </Text>
          {!!subtitle && (
            <Text
              numberOfLines={1}
              style={[styles.detailSub, { color: d.muted, textAlign: align }]}
            >
              {subtitle}
            </Text>
          )}
        </View>
        {right}
      </View>
      {menu && <SideDrawer visible={drawer} onClose={() => setDrawer(false)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  detailRow: { alignItems: "center", paddingHorizontal: 16 },
  detailTitle: { ...textStyle("h3"), fontSize: 20, lineHeight: 26 },
  detailSub: { ...textStyle("label", "regular"), marginTop: 1 },
  homeRow: {
    alignItems: "center",
    paddingHorizontal: 16,
    minHeight: 60,
    paddingBottom: 6,
  },
  squareBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  roundBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  brandTile: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  homeBrand: { ...textStyle("bodyLarge", "semibold") },
  homeRole: { ...textStyle("bodySmall", "semibold"), fontSize: 10 },
  homeAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  bellBadge: {
    position: "absolute",
    top: -6,
    right: -8,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  bellBadgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    lineHeight: 13,
    fontFamily: F.sansSemi,
  },
  largeBtn: {
    borderRadius: BUTTON_RADIUS,
    height: 54,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  titleRow: { alignItems: "center", paddingHorizontal: 16 },
  title: { flex: 1, ...textStyle("h1"), fontSize: 22, lineHeight: 30 },
  pillTab: {
    height: 38,
    minWidth: 64,
    paddingHorizontal: 16,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  menuDot: {
    position: "absolute",
    top: -1,
    right: -2,
    width: 9,
    height: 9,
    borderRadius: 5,
    borderWidth: 1.5,
  },
  tabsRow: { paddingHorizontal: 16, marginTop: 8 },
  tab: { paddingTop: 0 },
  tabText: { ...textScale("body"), paddingBottom: 6 },
  tabLine: { height: 2, borderRadius: 1 },
  section: { ...textStyle("bodySmall", "semibold", "mono") },

  card: { borderWidth: 1, borderRadius: 24 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 999,
    height: 28,
    paddingHorizontal: 10,
  },
  pillText: { ...textStyle("bodySmall", "semibold"), marginLeft: 4 },
  btn: {
    borderRadius: BUTTON_RADIUS,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  fieldLabel: { ...textStyle("label", "semibold"), marginBottom: 5 },
  field: {
    height: 54,
    borderWidth: 1,
    borderRadius: 14,
    alignItems: "center",
    paddingHorizontal: 14,
  },
  switchTrack: { width: 52, height: 28, borderRadius: 14 },
  switchKnob: {
    position: "absolute",
    top: 3,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#FFFFFF",
  },
});
