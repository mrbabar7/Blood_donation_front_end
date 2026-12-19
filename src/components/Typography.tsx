import React from "react";
import { TextProps } from "react-native";
import AppText from "./AppText";
import { FontWeightName } from "../theme/typography";

// Thin semantic wrappers over <AppText>. They only choose the token; every Text
// prop (style overrides, numberOfLines, ellipsizeMode, selectable, accessibility
// props, maxFontSizeMultiplier ...) is passed straight through to AppText.
//
//   <Heading level={2}>Requests</Heading>      -> h2, accessibilityRole="header"
//   <BodyText>Plain paragraph</BodyText>        -> body
//   <BodyText size="small" weight="medium" />   -> bodySmall / medium
//   <BodyText size="caption">12 min ago</BodyText>

type HeadingProps = TextProps & {
  level?: 1 | 2 | 3 | 4;
  weight?: FontWeightName;
};

export function Heading({ level = 2, weight, accessibilityRole = "header", ...rest }: HeadingProps) {
  const variant = (["h1", "h2", "h3", "h4"] as const)[level - 1];
  return <AppText variant={variant} weight={weight} accessibilityRole={accessibilityRole} {...rest} />;
}

type BodyProps = TextProps & {
  size?: "large" | "regular" | "small" | "caption";
  weight?: FontWeightName;
  mono?: boolean;
};

const BODY_VARIANT = {
  large: "bodyLarge",
  regular: "body",
  small: "bodySmall",
  caption: "caption",
} as const;

export function BodyText({ size = "regular", weight, mono, ...rest }: BodyProps) {
  return <AppText variant={BODY_VARIANT[size]} weight={weight} mono={mono} {...rest} />;
}
