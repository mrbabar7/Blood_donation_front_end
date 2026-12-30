import React, { useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ViewStyle,
  StyleProp,
  Animated,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLanguage } from "../context/LanguageContext";
import { useDesign } from "../theme/redesign";
import { F } from "../theme/fonts";
import { cardDepth, buttonDepth } from "../theme/depth";
import { BUTTON_RADIUS } from "../theme/tokens";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialSymbolName } from "../theme/materialSymbolPaths";
import SideDrawer from "./SideDrawer";
import LineIcon from "./LineIcon";
import RoundButton from "./RoundButton";
import { textStyle, textScale, urduLineHeight } from "../theme/typography";
import AppButton from "./AppButton";
import Icon from "./Icon";
import UserAvatar from "./UserAvatar";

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
}: {
  title: string;
  right?: React.ReactNode;
  tabs?: HeaderTab[];
  activeTab?: string;
  onTab?: (key: string) => void;
}) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const rowDir = isRTL ? "row-reverse" : "row";
  return (
    <View style={{ backgroundColor: d.canvas }}>
      <DetailHeader title={title} menu right={right} />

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
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: "default" | "danger" | "soft";
}) {
  const d = useDesign();
  return (
    <View
      style={[
        styles.card,
        cardDepth(d.dark, 2),
        {
          backgroundColor: d.surface,
          borderRadius: 24,
          overflow: "visible",
          borderWidth: 1,
          borderColor:
            tone === "danger"
              ? d.dark
                ? d.red + "66"
                : "#F1CFCB"
              : tone === "soft"
                ? d.borderSoft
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
            borderRadius: 23,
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
  const { isRTL } = useLanguage();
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
        { minHeight: height, paddingVertical: 4, gap: 7, flexDirection: isRTL ? "row-reverse" : "row", opacity: loading ? 1 : disabled ? 0.5 : 1 },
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
        <ActivityIndicator
          size="small"
          color={ink || variant === "outline" ? d.ink : color}
        />
      )}
      {icon && !loading && (
        <Icon symbol={icon} size="small" color={iconColor ?? color} />
      )}
      <Text
        style={{
          ...textStyle("label", "semibold"),
          color: ink || (icon && variant === "outline") ? d.ink : color,
          flexShrink: 1,
          textAlign: "center",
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
  label,
}: {
  /** What the switch turns on, for screen readers. */
  label?: string;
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
      accessibilityLabel={label}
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

export { default as FormField } from "./Field";

/** Row divider inside a Card. */
export function Divider() {
  const d = useDesign();
  return <View style={{ height: 1, backgroundColor: d.divider }} />;
}

/** Full-width action button (Register as a donor, Find donors, ...). */
export function LargeButton({
  icon,
  loading = false,
  ...rest
}: {
  label: string;
  onPress?: () => unknown;
  variant?: "primary" | "red" | "outline";
  icon?: React.ReactNode;
  height?: number;
  disabled?: boolean;
  /** Shows a spinner in place of the icon and blocks presses; the label is kept. */
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  return <AppButton {...rest} adornment={icon} isLoading={loading} />;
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
  menu,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void; // not needed with `menu`
  menu?: boolean; // hamburger (opens the side drawer) instead of the back arrow
  right?: React.ReactNode;
}) {
  const d = useDesign();
  const insets = useSafeAreaInsets();
  const { t, isRTL } = useLanguage();
  const align = isRTL ? "right" : "left";
  const [drawer, setDrawer] = useState(false);
  return (
    <View style={{ backgroundColor: d.canvas, paddingTop: insets.top }}>
      <View
        style={[
          styles.detailRow,
          {
            flexDirection: isRTL ? "row-reverse" : "row",
            minHeight: subtitle ? 64 : 56,
          },
        ]}
      >
        <RoundButton testID={menu ? "header-menu" : "page-back"} label={t(menu ? "menuLabel" : "goBackLabel")} onPress={menu ? () => setDrawer(true) : onBack}>
          {menu ? (
            <LineIcon name="menu" size={22} color={d.ink} />
          ) : (
            <View style={isRTL ? { transform: [{ scaleX: -1 }] } : undefined}>
              <Icon symbol="arrowBack" size={22} color={d.ink} />
            </View>
          )}
        </RoundButton>
        <View
          style={[
            { flex: 1 },
            isRTL ? { marginRight: 14 } : { marginLeft: 14 },
          ]}
        >
          <Text
            numberOfLines={2}
            accessibilityRole="header"
            style={[styles.detailTitle, { color: d.ink, textAlign: align, lineHeight: urduLineHeight(26, isRTL) }]}
          >
            {title}
          </Text>
          {!!subtitle && (
            <Text
              numberOfLines={1}
              style={[styles.detailSub, { color: d.muted, textAlign: align, lineHeight: urduLineHeight(18, isRTL) }]}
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
  tabsRow: { paddingHorizontal: 16, marginTop: 8 },
  tabText: { ...textScale("body"), paddingBottom: 6 },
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
