// import React, {
//   useCallback,
//   useEffect,
//   useMemo,
//   useRef,
//   useState,
// } from "react";
// import {
//   View,
//   Text,
//   Pressable,
//   Modal,
//   FlatList,
//   TextInput,
//   StyleSheet,
//   Keyboard,
//   Platform,
//   KeyboardEvent,
//   useWindowDimensions,
// } from "react-native";
// import { useSafeAreaInsets } from "react-native-safe-area-context";
// import { useAppTheme } from "../theme/ThemeContext";
// import { typography, radii } from "../theme/tokens";

// import { useLanguage } from "../context/LanguageContext";
// import { useDesign } from "../theme/redesign";
// import {
//   textStyle,
//   textScale,
//   inputScale,
//   sansWeight,
// } from "../theme/typography";
// import Icon from "./Icon";

// const SEARCH_THRESHOLD = 8;

// const SHEET_HEIGHT_RATIO = 0.8;
// const SHEET_TOP_GAP = 12;

// export default function Dropdown({
//   label,
//   value,
//   options,
//   onSelect,
//   placeholder,
//   disabled,
//   compact,
//   searchable,
// }: {
//   label: string;
//   value: string | null;
//   options: string[];
//   onSelect: (value: string) => void;
//   placeholder?: string;
//   disabled?: boolean;

//   compact?: boolean;

//   searchable?: boolean;
// }) {
//   const { theme } = useAppTheme();
//   const d = useDesign();
//   const { t, isRTL } = useLanguage();
//   const resolvedPlaceholder = placeholder ?? t("selectPlaceholder");
//   const [open, setOpen] = useState(false);
//   const [query, setQuery] = useState("");
//   const insets = useSafeAreaInsets();
//   const { height: windowHeight } = useWindowDimensions();

//   const rootRef = useRef<View>(null);
//   const [rootHeight, setRootHeight] = useState(0);
//   const [rootBottom, setRootBottom] = useState(0); // window-coordinate bottom of the root
//   const [keyboardTop, setKeyboardTop] = useState<number | null>(null);

//   const measureRoot = useCallback(() => {
//     rootRef.current?.measureInWindow((_x, y, _w, h) => {
//       if (h > 0) {
//         setRootHeight(h);
//         setRootBottom(y + h);
//       }
//     });
//   }, []);

//   useEffect(() => {
//     if (!open) {
//       // Closed: drop every keyboard-derived value so the next open starts clean.
//       setKeyboardTop(null);
//       return;
//     }
//     const ios = Platform.OS === "ios";
//     const onShow = (e: KeyboardEvent) => {
//       setKeyboardTop(e.endCoordinates.screenY);
//       requestAnimationFrame(measureRoot);
//     };
//     const onHide = () => {
//       setKeyboardTop(null);
//       requestAnimationFrame(measureRoot);
//     };
//     const subs = [
//       Keyboard.addListener(
//         ios ? "keyboardWillChangeFrame" : "keyboardDidShow",
//         onShow,
//       ),
//       Keyboard.addListener(
//         ios ? "keyboardWillHide" : "keyboardDidHide",
//         onHide,
//       ),
//     ];
//     return () => subs.forEach((s) => s.remove());
//   }, [open, measureRoot]);

//   const keyboardOverlap =
//     keyboardTop == null ? 0 : Math.max(0, Math.round(rootBottom - keyboardTop));
//   const keyboardVisible = keyboardOverlap > 0;
//   // Visible area for the sheet: above the keyboard and below the status bar.
//   // Before the first measurement, fall back to the window height so the sheet
//   // never renders content-sized for a frame.
//   const baseHeight = rootHeight > 0 ? rootHeight : windowHeight;
//   const usableHeight = Math.max(
//     0,
//     baseHeight - keyboardOverlap - insets.top - SHEET_TOP_GAP,
//   );
//   const sheetHeight = Math.min(
//     Math.round(baseHeight * SHEET_HEIGHT_RATIO),
//     usableHeight,
//   );

//   const showSearch = !!searchable || options.length > SEARCH_THRESHOLD;

//   const filteredOptions = useMemo(() => {
//     const q = query.trim().toLowerCase();
//     if (!q) return options;
//     return options.filter((o) => o.toLowerCase().includes(q));
//   }, [options, query]);

//   const closeSheet = () => {
//     setOpen(false);
//     setQuery("");
//   };

//   return (
//     <View style={{ marginBottom: compact ? 0 : 16 }}>
//       {compact ? (
//         <Pressable
//           onPress={() => !disabled && options.length > 0 && setOpen(true)}
//           accessibilityRole="button"
//           accessibilityLabel={label}
//           style={[
//             styles.compactField,
//             {
//               borderColor: d.border,
//               backgroundColor: d.surface,
//               opacity: disabled || options.length === 0 ? 0.55 : 1,
//               flexDirection: isRTL ? "row-reverse" : "row",
//             },
//           ]}
//         >
//           <Text
//             numberOfLines={1}
//             style={{
//               flex: 1,
//               ...textStyle("bodyLarge", "regular"),
//               color: value ? d.ink : d.muted,
//               textAlign: isRTL ? "right" : "left",
//             }}
//           >
//             {value ??
//               (options.length === 0
//                 ? t("selectProvinceFirst")
//                 : resolvedPlaceholder)}
//           </Text>
//           <Icon symbol="expandMore" size="medium" tone="secondary" />
//         </Pressable>
//       ) : (
//         <>
//           <Text
//             style={[
//               typography.label,
//               {
//                 color: theme.textSecondary,
//                 marginBottom: 6,
//                 textAlign: isRTL ? "right" : "left",
//               },
//             ]}
//           >
//             {label}
//           </Text>
//           <Pressable
//             onPress={() => !disabled && options.length > 0 && setOpen(true)}
//             style={[
//               styles.field,
//               {
//                 borderColor: theme.border,
//                 backgroundColor: disabled ? theme.surfaceAlt : theme.surface,
//                 opacity: disabled || options.length === 0 ? 0.6 : 1,
//               },
//             ]}
//           >
//             <Text
//               style={{
//                 color: value ? theme.textPrimary : theme.textSecondary,
//                 ...textScale("bodyLarge"),
//               }}
//             >
//               {value ??
//                 (options.length === 0
//                   ? t("selectProvinceFirst")
//                   : resolvedPlaceholder)}
//             </Text>
//             <Text style={{ color: theme.textSecondary }}>▾</Text>
//           </Pressable>
//         </>
//       )}

//       <Modal
//         visible={open}
//         transparent
//         animationType="slide"
//         statusBarTranslucent
//         onRequestClose={closeSheet}
//         supportedOrientations={[
//           "portrait",
//           "portrait-upside-down",
//           "landscape",
//           "landscape-left",
//           "landscape-right",
//         ]}
//       >
//         <View ref={rootRef} style={{ flex: 1 }} onLayout={measureRoot}>
//           <Pressable style={styles.overlay} onPress={closeSheet} />
//           <View
//             style={[
//               styles.sheet,
//               {
//                 backgroundColor: theme.surface,
//                 // Lifted exactly by the part of the keyboard that covers the modal.
//                 bottom: keyboardOverlap,
//                 // With the keyboard open the home-indicator / nav-bar inset is
//                 // already covered by the keyboard; otherwise respect it.
//                 paddingBottom: keyboardVisible
//                   ? 12
//                   : Math.max(insets.bottom, 12) + 12,
//               },
//               // Searchable lists get a fixed, bounded height so 100, 5, 1 or 0
//               // matches all look identical; short lists (no search) just wrap
//               // their content up to the same bound.
//               showSearch ? { height: sheetHeight } : { maxHeight: sheetHeight },
//             ]}
//           >
//             <View style={styles.handle} />
//             <Text
//               style={[
//                 typography.h3,
//                 {
//                   color: theme.textPrimary,
//                   marginBottom: 14,
//                   textAlign: isRTL ? "right" : "left",
//                 },
//               ]}
//             >
//               {label}
//             </Text>

//             {showSearch && (
//               <View
//                 style={[
//                   styles.searchWrap,
//                   {
//                     borderColor: theme.border,
//                     backgroundColor: theme.surfaceAlt,
//                   },
//                 ]}
//               >
//                 <TextInput
//                   value={query}
//                   onChangeText={setQuery}
//                   placeholder={t("searchPlaceholderTemplate").replace(
//                     "{type}",
//                     label,
//                   )}
//                   placeholderTextColor={theme.textSecondary}
//                   autoCorrect={false}
//                   autoCapitalize="none"
//                   style={[
//                     styles.searchInput,
//                     {
//                       color: theme.textPrimary,
//                       textAlign: isRTL ? "right" : "left",
//                     },
//                   ]}
//                 />
//                 {query.length > 0 && (
//                   <Pressable onPress={() => setQuery("")} hitSlop={10}>
//                     <Icon
//                       name="close"
//                       size="medium"
//                       color={theme.textSecondary}
//                     />
//                   </Pressable>
//                 )}
//               </View>
//             )}

//             {filteredOptions.length === 0 ? (
//               <View style={styles.emptyWrap}>
//                 <Text
//                   style={{
//                     color: theme.textSecondary,
//                     textAlign: "center",
//                     ...textScale("bodyLarge"),
//                   }}
//                 >
//                   {t("noResultsFound")}
//                 </Text>
//               </View>
//             ) : (
//               <FlatList
//                 data={filteredOptions}
//                 keyExtractor={(item) => item}
//                 // Fills whatever is left under the fixed title + search box.
//                 style={showSearch ? { flex: 1 } : undefined}
//                 keyboardShouldPersistTaps="handled"
//                 renderItem={({ item }) => (
//                   <Pressable
//                     onPress={() => {
//                       onSelect(item);
//                       closeSheet();
//                     }}
//                     style={[styles.option, { borderBottomColor: theme.border }]}
//                   >
//                     <Text
//                       style={{
//                         color:
//                           item === value ? theme.primary : theme.textPrimary,
//                         fontFamily:
//                           item === value
//                             ? sansWeight("bold")
//                             : sansWeight("regular"),
//                         ...textScale("bodyLarge"),
//                       }}
//                     >
//                       {item}
//                     </Text>
//                     {item === value && (
//                       <Icon
//                         name="checkmark"
//                         size="medium"
//                         color={theme.primary}
//                       />
//                     )}
//                   </Pressable>
//                 )}
//               />
//             )}
//           </View>
//         </View>
//       </Modal>
//     </View>
//   );
// }

// const styles = StyleSheet.create({
//   compactField: {
//     height: 54,
//     borderWidth: 1,
//     borderRadius: 14,
//     paddingHorizontal: 14,
//     alignItems: "center",
//   },
//   field: {
//     height: 56,
//     borderWidth: 1.5,
//     borderRadius: radii.md,
//     paddingHorizontal: 16,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//   },
//   overlay: {
//     ...StyleSheet.absoluteFillObject,
//     backgroundColor: "rgba(0,0,0,0.4)",
//   },
//   sheet: {
//     position: "absolute",
//     bottom: 0,
//     left: 0,
//     right: 0,
//     borderTopLeftRadius: radii.xl,
//     borderTopRightRadius: radii.xl,
//     paddingHorizontal: 20,
//     paddingTop: 20,
//     paddingBottom: 36,
//   },
//   emptyWrap: {
//     flex: 1,
//     alignItems: "center",
//     justifyContent: "center",
//     paddingVertical: 24,
//   },
//   handle: {
//     width: 40,
//     height: 4,
//     borderRadius: 2,
//     backgroundColor: "#ccc",
//     alignSelf: "center",
//     marginBottom: 16,
//   },
//   searchWrap: {
//     flexDirection: "row",
//     alignItems: "center",
//     borderWidth: 1.5,
//     borderRadius: radii.md,
//     paddingHorizontal: 14,
//     height: 44,
//     marginBottom: 12,
//   },
//   searchInput: { flex: 1, ...inputScale("bodyLarge"), height: "100%" },
//   option: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "center",
//     paddingVertical: 14,
//     borderBottomWidth: 1,
//   },
// });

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
  Modal,
  FlatList,
  TextInput,
  StyleSheet,
  Keyboard,
  Platform,
  KeyboardEvent,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme } from "../theme/ThemeContext";
import { typography, radii } from "../theme/tokens";

import { useLanguage } from "../context/LanguageContext";
import { useDesign } from "../theme/redesign";
import {
  textStyle,
  textScale,
  inputScale,
  sansWeight,
} from "../theme/typography";
import Icon from "./Icon";

const SEARCH_THRESHOLD = 8;

const SHEET_HEIGHT_RATIO = 0.8;
const SHEET_TOP_GAP = 12;

export default function Dropdown({
  label,
  value,
  options,
  onSelect,
  placeholder,
  disabled,
  compact,
  searchable,
  premium = false,
}: {
  label: string;
  value: string | null;
  options: string[];
  onSelect: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;

  compact?: boolean;

  searchable?: boolean;
  /** Matches the elevated donor-profile input treatment. */
  premium?: boolean;
}) {
  const { theme } = useAppTheme();
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const resolvedPlaceholder = placeholder ?? t("selectPlaceholder");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();

  const rootRef = useRef<View>(null);
  const [rootHeight, setRootHeight] = useState(0);
  const [rootBottom, setRootBottom] = useState(0); // window-coordinate bottom of the root
  const [keyboardTop, setKeyboardTop] = useState<number | null>(null);

  const measureRoot = useCallback(() => {
    rootRef.current?.measureInWindow((_x, y, _w, h) => {
      if (h > 0) {
        setRootHeight(h);
        setRootBottom(y + h);
      }
    });
  }, []);

  useEffect(() => {
    if (!open) {
      // Closed: drop every keyboard-derived value so the next open starts clean.
      setKeyboardTop(null);
      return;
    }
    const ios = Platform.OS === "ios";
    const onShow = (e: KeyboardEvent) => {
      setKeyboardTop(e.endCoordinates.screenY);
      requestAnimationFrame(measureRoot);
    };
    const onHide = () => {
      setKeyboardTop(null);
      requestAnimationFrame(measureRoot);
    };
    const subs = [
      Keyboard.addListener(
        ios ? "keyboardWillChangeFrame" : "keyboardDidShow",
        onShow,
      ),
      Keyboard.addListener(
        ios ? "keyboardWillHide" : "keyboardDidHide",
        onHide,
      ),
    ];
    return () => subs.forEach((s) => s.remove());
  }, [open, measureRoot]);

  const keyboardOverlap =
    keyboardTop == null ? 0 : Math.max(0, Math.round(rootBottom - keyboardTop));
  const keyboardVisible = keyboardOverlap > 0;
  // Visible area for the sheet: above the keyboard and below the status bar.
  // Before the first measurement, fall back to the window height so the sheet
  // never renders content-sized for a frame.
  const baseHeight = rootHeight > 0 ? rootHeight : windowHeight;
  const usableHeight = Math.max(
    0,
    baseHeight - keyboardOverlap - insets.top - SHEET_TOP_GAP,
  );
  const sheetHeight = Math.min(
    Math.round(baseHeight * SHEET_HEIGHT_RATIO),
    usableHeight,
  );

  const showSearch = !!searchable || options.length > SEARCH_THRESHOLD;

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.toLowerCase().includes(q));
  }, [options, query]);

  const closeSheet = () => {
    setOpen(false);
    setQuery("");
  };

  return (
    <View style={{ marginBottom: compact ? 0 : 16 }}>
      {compact ? (
        <Pressable
          onPress={() => !disabled && options.length > 0 && setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={label}
          style={[
            styles.compactField,
            {
              borderColor: premium ? (d.dark ? d.border : "#EBCBD1") : d.border,
              backgroundColor: premium && !d.dark ? "#FFF8F9" : d.surface,
              borderRadius: premium ? 28 : 14,
              borderWidth: premium ? 1.35 : 1,
              height: premium ? 60 : 54,
              paddingHorizontal: premium ? 19 : 14,
              opacity: disabled || options.length === 0 ? 0.55 : 1,
              flexDirection: isRTL ? "row-reverse" : "row",
            },
          ]}
        >
          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              ...textStyle("bodyLarge", "regular"),
              color: value ? d.ink : d.muted,
              textAlign: isRTL ? "right" : "left",
            }}
          >
            {value ??
              (options.length === 0
                ? t("selectProvinceFirst")
                : resolvedPlaceholder)}
          </Text>
          <Icon symbol="expandMore" size="medium" tone="secondary" />
        </Pressable>
      ) : (
        <>
          <Text
            style={[
              typography.label,
              {
                color: theme.textSecondary,
                marginBottom: 6,
                textAlign: isRTL ? "right" : "left",
              },
            ]}
          >
            {label}
          </Text>
          <Pressable
            onPress={() => !disabled && options.length > 0 && setOpen(true)}
            style={[
              styles.field,
              {
                borderColor: theme.border,
                backgroundColor: disabled ? theme.surfaceAlt : theme.surface,
                opacity: disabled || options.length === 0 ? 0.6 : 1,
              },
            ]}
          >
            <Text
              style={{
                color: value ? theme.textPrimary : theme.textSecondary,
                ...textScale("bodyLarge"),
              }}
            >
              {value ??
                (options.length === 0
                  ? t("selectProvinceFirst")
                  : resolvedPlaceholder)}
            </Text>
            <Text style={{ color: theme.textSecondary }}>▾</Text>
          </Pressable>
        </>
      )}

      <Modal
        visible={open}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={closeSheet}
        supportedOrientations={[
          "portrait",
          "portrait-upside-down",
          "landscape",
          "landscape-left",
          "landscape-right",
        ]}
      >
        <View ref={rootRef} style={{ flex: 1 }} onLayout={measureRoot}>
          <Pressable style={styles.overlay} onPress={closeSheet} />
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: theme.surface,
                // Lifted exactly by the part of the keyboard that covers the modal.
                bottom: keyboardOverlap,
                // With the keyboard open the home-indicator / nav-bar inset is
                // already covered by the keyboard; otherwise respect it.
                paddingBottom: keyboardVisible
                  ? 12
                  : Math.max(insets.bottom, 12) + 12,
              },
              // Searchable lists get a fixed, bounded height so 100, 5, 1 or 0
              // matches all look identical; short lists (no search) just wrap
              // their content up to the same bound.
              showSearch ? { height: sheetHeight } : { maxHeight: sheetHeight },
            ]}
          >
            <View style={styles.handle} />
            <Text
              style={[
                typography.h3,
                {
                  color: theme.textPrimary,
                  marginBottom: 14,
                  textAlign: isRTL ? "right" : "left",
                },
              ]}
            >
              {label}
            </Text>

            {showSearch && (
              <View
                style={[
                  styles.searchWrap,
                  {
                    borderColor: theme.border,
                    backgroundColor: theme.surfaceAlt,
                  },
                ]}
              >
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder={t("searchPlaceholderTemplate").replace(
                    "{type}",
                    label,
                  )}
                  placeholderTextColor={theme.textSecondary}
                  autoCorrect={false}
                  autoCapitalize="none"
                  style={[
                    styles.searchInput,
                    {
                      color: theme.textPrimary,
                      textAlign: isRTL ? "right" : "left",
                    },
                  ]}
                />
                {query.length > 0 && (
                  <Pressable onPress={() => setQuery("")} hitSlop={10}>
                    <Icon
                      name="close"
                      size="medium"
                      color={theme.textSecondary}
                    />
                  </Pressable>
                )}
              </View>
            )}

            {filteredOptions.length === 0 ? (
              <View style={styles.emptyWrap}>
                <Text
                  style={{
                    color: theme.textSecondary,
                    textAlign: "center",
                    ...textScale("bodyLarge"),
                  }}
                >
                  {t("noResultsFound")}
                </Text>
              </View>
            ) : (
              <FlatList
                data={filteredOptions}
                keyExtractor={(item) => item}
                // Fills whatever is left under the fixed title + search box.
                style={showSearch ? { flex: 1 } : undefined}
                keyboardShouldPersistTaps="handled"
                renderItem={({ item }) => (
                  <Pressable
                    onPress={() => {
                      onSelect(item);
                      closeSheet();
                    }}
                    style={[styles.option, { borderBottomColor: theme.border }]}
                  >
                    <Text
                      style={{
                        color:
                          item === value ? theme.primary : theme.textPrimary,
                        fontFamily:
                          item === value
                            ? sansWeight("bold")
                            : sansWeight("regular"),
                        ...textScale("bodyLarge"),
                      }}
                    >
                      {item}
                    </Text>
                    {item === value && (
                      <Icon
                        name="checkmark"
                        size="medium"
                        color={theme.primary}
                      />
                    )}
                  </Pressable>
                )}
              />
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  compactField: {
    height: 54,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    alignItems: "center",
  },
  field: {
    height: 56,
    borderWidth: 1.5,
    borderRadius: radii.md,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.4)",
  },
  sheet: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 36,
  },
  emptyWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 24,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#ccc",
    alignSelf: "center",
    marginBottom: 16,
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    height: 44,
    marginBottom: 12,
  },
  searchInput: { flex: 1, ...inputScale("bodyLarge"), height: "100%" },
  option: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
});
