import React, { useEffect, useState } from "react";
import { View, Pressable } from "react-native";
import { useAppTheme } from "../theme/ThemeContext";
import { useLanguage } from "../context/LanguageContext";
import AppModal from "./AppModal";
import Icon from "./Icon";

// Replaces the old Alert.alert 5-button (★ … ★★★★★) picker used everywhere a
// donation gets marked complete — same "pick 1-5 stars, then submit" flow,
// now as tappable stars in a themed modal instead of stacked alert buttons.
export default function RatingModal({
  visible,
  onClose,
  onSubmit,
  submitting,
  title,
  message,
}: {
  visible: boolean;
  onClose: () => void;
  onSubmit: (stars: number) => void;
  submitting?: boolean;
  title: string;
  message: string;
}) {
  const { theme } = useAppTheme();
  const { t } = useLanguage();
  const [stars, setStars] = useState(5);

  // Reset to the default 5-star selection each time the modal is (re)opened
  // for a new donor, rather than remembering the last pick made elsewhere.
  useEffect(() => {
    if (visible) setStars(5);
  }, [visible]);

  return (
    <AppModal
      visible={visible}
      onClose={onClose}
      title={title}
      message={message}
      tone="success"
      icon="star"
      buttons={[
        { label: t("cancelLabel"), variant: "outline", onPress: onClose },
        { label: t("submitRatingLabel"), loading: submitting, onPress: () => onSubmit(stars) },
      ]}
    >
      <View style={{ flexDirection: "row", justifyContent: "center" }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} testID={`star-${n}`} accessibilityRole="radio" accessibilityLabel={`${n} / 5`} accessibilityState={{ selected: n === stars }} onPress={() => setStars(n)} hitSlop={6} style={{ marginHorizontal: 4 }}>
            <Icon
              name={n <= stars ? "star" : "star-outline"}
              size={34}
              color={n <= stars ? theme.attention : theme.border}
            />
          </Pressable>
        ))}
      </View>
    </AppModal>
  );
}
