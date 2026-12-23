import React, { useEffect, useState } from "react";
import { Image, View, Pressable, ActivityIndicator, Text } from "react-native";
import { API_URL } from "../../config";
import { APP_VERSION_HEADERS, CLIENT_REALTIME_HEADER, CLIENT_REALTIME_VERSION } from "../../api/client";
import { getAccessToken } from "../../services/sessionStorage";
import { useDesign } from "../../theme/redesign";

// A private photo in a service conversation. The address only works with the signed-in
// person's own token (the server checks access on every load and nothing is cached),
// so a copied link opens nothing.
export default function ConversationImage({
  path,
  localUri,
  width,
  height,
  failedText,
  onPress,
}: {
  path: string;
  localUri?: string;
  width?: number | null;
  height?: number | null;
  failedText: string;
  onPress?: () => void;
}) {
  const d = useDesign();
  const [token, setToken] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true;
    if (!localUri) getAccessToken().then((tk) => live && setToken(tk || ""));
    return () => {
      live = false;
    };
  }, [localUri]);
  const w = 220;
  const h = width && height ? Math.max(120, Math.min(320, Math.round((w * height) / width))) : 180;
  const source = localUri
    ? { uri: localUri }
    : token !== null
      ? { uri: `${API_URL}${path}`, headers: { Authorization: `Bearer ${token}`, [CLIENT_REALTIME_HEADER]: CLIENT_REALTIME_VERSION, ...APP_VERSION_HEADERS }, cache: "reload" as const }
      : null;
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={{ width: w, height: h, borderRadius: 12, overflow: "hidden", backgroundColor: d.canvasAlt }}>
      {source && !failed ? (
        <Image source={source} style={{ width: w, height: h }} resizeMode="cover" onLoadEnd={() => setLoading(false)} onError={() => setFailed(true)} />
      ) : null}
      {failed ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 12 }}>
          <Text style={{ color: d.text2, textAlign: "center" }}>{failedText}</Text>
        </View>
      ) : loading ? (
        <View style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center" } as any}>
          <ActivityIndicator color={d.muted} />
        </View>
      ) : null}
    </Pressable>
  );
}
