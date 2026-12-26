import React, { useEffect, useState } from "react";
import { ActivityIndicator, Image, Pressable, View } from "react-native";
import AppText from "../AppText";
import Icon from "../Icon";
import { API_URL } from "../../config";
import { APP_VERSION_HEADERS, CLIENT_REALTIME_HEADER, CLIENT_REALTIME_VERSION } from "../../api/client";
import { getAccessToken } from "../../services/sessionStorage";
import { useDesign } from "../../theme/redesign";

// A private photo in a chat. A server path opens only with the signed-in person's own
// token (the server checks access on every load and nothing is cached), so a copied link
// opens nothing. Old photos are full links and load without the token.
export default function ConversationImage({ path, localUri, width, height, failedText, label, full = false, onPress, onLongPress }: {
  path: string;
  localUri?: string;
  width?: number | null;
  height?: number | null;
  failedText: string;
  label?: string;
  /** Fill the space and show the whole photo. */
  full?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
}) {
  const d = useDesign();
  const isPrivate = !localUri && path.startsWith("/");
  const [token, setToken] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!isPrivate) return;
    let live = true;
    getAccessToken().then((tk) => live && setToken(tk || ""));
    return () => {
      live = false;
    };
  }, [isPrivate, attempt]);
  const h = width && height ? Math.max(130, Math.min(300, Math.round((230 * height) / width))) : 190;
  const size = full ? { width: "100%" as const, height: "100%" as const } : { width: 230, height: h };
  const uri = localUri || (isPrivate ? `${API_URL}${path}` : path);
  const source = !isPrivate
    ? { uri }
    : token !== null
      ? { uri, headers: { Authorization: `Bearer ${token}`, [CLIENT_REALTIME_HEADER]: CLIENT_REALTIME_VERSION, ...APP_VERSION_HEADERS }, cache: "reload" as const }
      : null;
  const failed = state === "failed";
  const retry = () => {
    setState("loading");
    setAttempt((n) => n + 1);
  };
  return (
    <Pressable
      onPress={failed ? retry : onPress}
      onLongPress={onLongPress}
      disabled={!failed && !onPress && !onLongPress}
      accessibilityRole={onPress ? "imagebutton" : "image"}
      accessibilityLabel={failed ? failedText : label}
      style={[size, { overflow: "hidden", borderRadius: full ? 0 : 14, backgroundColor: full ? "transparent" : d.canvasAlt }]}
    >
      {source && !failed ? (
        <Image key={attempt} source={source} style={{ width: "100%", height: "100%" }} resizeMode={full ? "contain" : "cover"} onLoad={() => setState("ready")} onError={() => setState("failed")} />
      ) : null}
      {state !== "ready" ? (
        <View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, alignItems: "center", justifyContent: "center", gap: 6, padding: 12 }}>
          {failed ? (
            <>
              <Icon name="refresh" size={22} color={full ? "#FFFFFF" : d.text2} />
              <AppText variant="bodySmall" style={{ color: full ? "#FFFFFF" : d.text2, textAlign: "center" }}>{failedText}</AppText>
            </>
          ) : (
            <ActivityIndicator color={full ? "#FFFFFF" : d.muted} />
          )}
        </View>
      ) : null}
    </Pressable>
  );
}
