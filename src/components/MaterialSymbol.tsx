import React from "react";
import Svg, { Path, Line } from "react-native-svg";
import { MATERIAL_SYMBOL_PATHS, MaterialSymbolName } from "../theme/materialSymbolPaths";

type Props = {
  name: MaterialSymbolName;
  size?: number;
  color?: string;
  // Draws a diagonal strike across the glyph (used for the "hide password"
  // state of the eye icon, which the design file only ships in one state).
  slash?: boolean;
};

// Renders a Material Symbols Outlined glyph taken verbatim from the design PDF.
export default function MaterialSymbol({ name, size = 24, color = "#000", slash }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 960 960">
      <Path d={MATERIAL_SYMBOL_PATHS[name]} fill={color} />
      {slash && (
        <>
          <Line x1={190} y1={150} x2={770} y2={810} stroke="#FFFFFF" strokeWidth={130} strokeLinecap="round" />
          <Line x1={190} y1={150} x2={770} y2={810} stroke={color} strokeWidth={70} strokeLinecap="round" />
        </>
      )}
    </Svg>
  );
}
