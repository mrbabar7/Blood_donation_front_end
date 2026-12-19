import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { textStyle } from "../theme/typography";

type Step = {
  title: string;
  description: string;
  targetRef?: React.RefObject<View | null>;
};

type Rect = { x: number; y: number; width: number; height: number };

/** Reusable, user-scoped first-visit coach marks with a measured spotlight. */
export default function SeekerCoachMarks({
  active,
  storageKey,
  steps,
}: {
  active: boolean;
  storageKey: string;
  steps: Step[];
}) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const { width, height } = useWindowDimensions();
  const [visible, setVisible] = useState(false);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const handY = useRef(new Animated.Value(0)).current;
  const checkedKey = useRef<string | null>(null);
  const step = steps[index];

  useEffect(() => {
    if (!active || checkedKey.current === storageKey) return;
    checkedKey.current = storageKey;
    let alive = true;
    AsyncStorage.getItem(storageKey)
      .then((done) => {
        if (alive && done !== "1" && steps.length > 0) {
          setIndex(0);
          setVisible(true);
        }
      })
      .catch(() => {
        if (alive && steps.length > 0) setVisible(true);
      });
    return () => {
      alive = false;
    };
  }, [active, storageKey, steps.length]);

  useEffect(() => {
    if (!visible || !step?.targetRef?.current) {
      setRect(null);
      return;
    }
    let frame = 0;
    frame = requestAnimationFrame(() => {
      step.targetRef?.current?.measureInWindow((x, y, w, h) => {
        if (y + h < 0 || y > height || x + w < 0 || x > width) {
          setRect(null);
          return;
        }
        setRect({ x, y, width: w, height: h });
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [visible, index, step?.targetRef, width, height]);

  useEffect(() => {
    if (!visible) return;
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(handY, { toValue: -7, duration: 420, useNativeDriver: true }),
        Animated.timing(handY, { toValue: 0, duration: 420, useNativeDriver: true }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [visible, handY]);

  const finish = () => {
    void AsyncStorage.setItem(storageKey, "1");
    setVisible(false);
    setRect(null);
  };
  const next = () => {
    if (index >= steps.length - 1) finish();
    else setIndex((value) => value + 1);
  };

  if (!visible || !step) return null;

  const pad = 7;
  const x = rect ? Math.max(0, rect.x - pad) : 0;
  const y = rect ? Math.max(0, rect.y - pad) : 0;
  const w = rect ? Math.min(width - x, rect.width + pad * 2) : 0;
  const h = rect ? Math.min(height - y, rect.height + pad * 2) : 0;
  const calloutBottom = Math.max(24, Math.min(height * 0.22, 150));

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={finish}>
      <View style={styles.root}>
        {rect ? (
          <>
            <View pointerEvents="none" style={[styles.scrim, { backgroundColor: d.scrim, top: 0, left: 0, right: 0, height: y }]} />
            <View pointerEvents="none" style={[styles.scrim, { backgroundColor: d.scrim, top: y, left: 0, width: x, height: h }]} />
            <View pointerEvents="none" style={[styles.scrim, { backgroundColor: d.scrim, top: y, left: x + w, right: 0, height: h }]} />
            <View pointerEvents="none" style={[styles.scrim, { backgroundColor: d.scrim, top: y + h, left: 0, right: 0, bottom: 0 }]} />
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                left: x,
                top: y,
                width: w,
                height: h,
                borderRadius: 16,
                borderWidth: 2,
                borderColor: d.teal,
                backgroundColor: "transparent",
              }}
            />
            <Animated.Text
              pointerEvents="none"
              style={{
                position: "absolute",
                left: Math.min(width - 52, Math.max(8, x + w - 40)),
                top: Math.max(28, y - 42),
                fontSize: 34,
                transform: [{ translateY: handY }],
              }}
            >
              👇
            </Animated.Text>
          </>
        ) : (
          <View pointerEvents="none" style={[StyleSheet.absoluteFillObject, { backgroundColor: d.scrim }]} />
        )}

        <View
          style={[
            styles.callout,
            {
              bottom: calloutBottom,
              backgroundColor: d.surface,
              borderColor: d.border,
              width: Math.min(width - 32, 440),
            },
          ]}
        >
          <View style={[styles.topLine, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
            <Text style={{ ...textStyle("label", "semibold"), color: d.teal }}>
              {t("coachStep").replace("{current}", String(index + 1)).replace("{total}", String(steps.length))}
            </Text>
            <Pressable onPress={finish} hitSlop={10} accessibilityRole="button">
              <Text style={{ ...textStyle("label", "semibold"), color: d.text2 }}>{t("coachSkip")}</Text>
            </Pressable>
          </View>
          <Text style={[styles.title, { color: d.ink, textAlign: isRTL ? "right" : "left" }]}>{step.title}</Text>
          <Text style={[styles.description, { color: d.text2, textAlign: isRTL ? "right" : "left" }]}>{step.description}</Text>
          <View style={[styles.footer, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
            <View style={styles.dots}>
              {steps.map((_, i) => (
                <View key={i} style={{ width: i === index ? 16 : 6, height: 6, borderRadius: 4, backgroundColor: i === index ? d.teal : d.border, marginRight: 5 }} />
              ))}
            </View>
            <Pressable onPress={next} style={({ pressed }) => [styles.next, { backgroundColor: d.buttonBottom, opacity: pressed ? 0.86 : 1 }]} accessibilityRole="button">
              <Text style={{ ...textStyle("button"), color: "#FFFFFF" }}>{index === steps.length - 1 ? t("coachDone") : t("coachNext")}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrim: { position: "absolute" },
  callout: {
    position: "absolute",
    alignSelf: "center",
    borderWidth: 1,
    borderRadius: 20,
    padding: 18,
    shadowColor: "#000000",
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  topLine: { alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  title: { ...textStyle("h3"), marginBottom: 7 },
  description: { ...textStyle("body"), lineHeight: 22 },
  footer: { alignItems: "center", justifyContent: "space-between", marginTop: 18 },
  dots: { flexDirection: "row", alignItems: "center" },
  next: { minWidth: 92, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
});
