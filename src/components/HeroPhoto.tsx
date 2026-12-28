import React, { useEffect, useState } from "react";
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useDesign } from "../theme/redesign";
import Icon from "./Icon";

/** A hero's photo from Admin, or a plain person icon when there is none or it can't be loaded. */
export default function HeroPhoto({ uri, name, iconSize, style }: { uri?: string; name: string; iconSize: number; style: StyleProp<ViewStyle> }) {
  const d = useDesign();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);
  return (
    <View style={[styles.box, { backgroundColor: d.tealTint }, style]}>
      {uri && !failed ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" onError={() => setFailed(true)} accessibilityLabel={name} />
      ) : (
        <Icon symbol="person" size={iconSize} color={d.teal} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ box: { overflow: "hidden", alignItems: "center", justifyContent: "center" } });
