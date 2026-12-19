import React, { useEffect, useState } from "react";
import { Image, ImageProps, StyleProp, View, ViewStyle } from "react-native";

type Props = ImageProps & {
  /** Rendered instead of the image once the URL has failed to load. */
  fallback?: React.ReactNode;
  /** Style for the wrapper that holds `fallback` (defaults to the image style). */
  fallbackStyle?: StyleProp<ViewStyle>;
};

/**
 * Image that stops showing (and re-requesting) a broken URL.
 * After one load error it renders `fallback` until the URI changes.
 */
function FallbackImage({ fallback = null, fallbackStyle, onError, ...rest }: Props) {
  const uri = (rest.source as { uri?: string } | undefined)?.uri;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [uri]);

  if (failed) {
    return <View style={[rest.style as StyleProp<ViewStyle>, fallbackStyle]}>{fallback}</View>;
  }
  return (
    <Image
      {...rest}
      onError={(e) => {
        setFailed(true);
        onError?.(e);
      }}
    />
  );
}

export default React.memo(FallbackImage);
