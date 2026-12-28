import React from "react";
import { Image } from "react-native";

// The app logo (red blood drop with a medical cross). `size` is the logo's height; the width follows
// the artwork's proportions (assets/images/splash-logo.png has the shape 185 x 256). `color` is accepted so
// existing call sites keep compiling, but the logo always uses its own brand colours.
const LOGO = require("../../assets/images/splash-logo.png");

export default function BrandMark({ size = 44 }: { size?: number; color?: string }) {
  return <Image source={LOGO} style={{ width: (size * 185) / 256, height: size }} resizeMode="contain" accessible={false} />;
}
