import React from "react";
import { Text, TextProps, StyleProp, TextStyle } from "react-native";
import { useLanguage } from "../context/LanguageContext";
import {
  FontFamilyKind,
  FontWeightName,
  MAX_FONT_SCALE,
  TypeRole,
  textStyle,
  typeScale,
  urduLineHeight,
} from "../theme/typography";

// Reusable text primitive. Use it for NEW text and for simple read-only labels
// (titles, captions, button labels). It is deliberately NOT swapped in
// everywhere: <TextInput>, nested/inline rich text and specialised views keep
// their own components and take tokens through `textStyle()/inputScale()`
// instead, so nothing that depends on Text semantics can break.
//
//   <AppText variant="h2">Title</AppText>
//   <AppText variant="body" weight="semibold" style={{ color }}>Name</AppText>
//
// What it adds over a bare <Text>:
//   * size / line height / family from the shared tokens
//   * Urdu-aware line height (taller line box so Nastaliq/Naskh isn't clipped)
//   * a font-scale ceiling so accessibility text sizes grow but cannot blow up
//     fixed-height controls (override with maxFontSizeMultiplier)
type Props = TextProps & {
  variant?: TypeRole;
  weight?: FontWeightName;
  mono?: boolean;
  style?: StyleProp<TextStyle>;
};

export default function AppText({
  variant = "body",
  weight,
  mono,
  style,
  maxFontSizeMultiplier = MAX_FONT_SCALE,
  ...rest
}: Props) {
  const { language } = useLanguage();
  const kind: FontFamilyKind = mono ? "mono" : "sans";
  const base = textStyle(variant, weight, kind);
  const lineHeight = urduLineHeight(typeScale[variant].lineHeight, language === "ur");
  return (
    <Text
      {...rest}
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={[base, { lineHeight }, style]}
    />
  );
}
