import React, { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, Pressable, Linking, Platform, AppState } from "react-native";
import MapView, { Marker, PROVIDER_DEFAULT } from "react-native-maps";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useAppTheme } from "../../src/theme/ThemeContext";
import { typography, radii, BUTTON_RADIUS } from "../../src/theme/tokens";
import { useLanguage } from "../../src/context/LanguageContext";
import { useAlert } from "../../src/context/AlertContext";
import { useSocket } from "../../src/context/SocketContext";
import { chatsApi } from "../../src/api/chats";
import { endLiveShare } from "../../src/chat/liveShare";
import { apiError } from "../../src/api/client";
import { textStyle, textScale, sansWeight } from "../../src/theme/typography";
import Icon from "../../src/components/Icon";

// Full-screen viewer for a location shared in chat (components/chat/MessageBubble.tsx's
// map-preview bubble navigates here on tap). Two modes depending on the
// message: a plain one-off dropped pin (isLive param absent/"0"), or an
// in-progress live share, where this screen subscribes to the same
// chat_location_update broadcast the chat screen listens to and animates the
// marker as new ticks arrive.
export default function SharedLocation() {
  const { theme } = useAppTheme();
  const { t, isRTL } = useLanguage();
  const rowDir = isRTL ? "row-reverse" : "row";
  const alert = useAlert();
  const router = useRouter();
  const socket = useSocket();
  const params = useLocalSearchParams<{
    latitude: string;
    longitude: string;
    label?: string;
    messageId?: string;
    chatKey?: string;
    isLive?: string;
    expiresAt?: string;
    mine?: string;
  }>();
  const mapRef = useRef<MapView>(null);

  const [coords, setCoords] = useState({ latitude: parseFloat(params.latitude), longitude: parseFloat(params.longitude) });
  const [isLive, setIsLive] = useState(params.isLive === "1");
  const [expiresAt] = useState<number | null>(params.expiresAt ? new Date(params.expiresAt).getTime() : null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(Date.now());
  // Just a render tick so the "updated Xs ago" / countdown text keeps
  // advancing without needing a fresh event to redraw itself.
  const [, forceTick] = useState(0);

  const hasCoords = Number.isFinite(coords.latitude) && Number.isFinite(coords.longitude);
  const isMine = params.mine === "1";

  useEffect(() => {
    if (!isLive) return;
    // Battery: this 1s re-render only matters while the screen is visible, so
    // it pauses with the app in the background and catches up on return.
    let interval: ReturnType<typeof setInterval> | null = null;
    const stop = () => {
      if (interval) clearInterval(interval);
      interval = null;
    };
    const start = () => {
      stop();
      forceTick((n) => n + 1);
      interval = setInterval(() => forceTick((n) => n + 1), 1000);
    };
    if (AppState.currentState === "active") start();
    const sub = AppState.addEventListener("change", (s) => (s === "active" ? start() : stop()));
    return () => {
      sub.remove();
      stop();
    };
  }, [isLive]);

  // Auto-flip to "ended" once expiresAt passes, even if no stop event arrives
  // (e.g. the sender's app was killed mid-share rather than tapping Stop).
  useEffect(() => {
    if (!isLive || !expiresAt) return;
    if (Date.now() >= expiresAt) { setIsLive(false); return; }
    const timer = setTimeout(() => setIsLive(false), expiresAt - Date.now());
    return () => clearTimeout(timer);
  }, [isLive, expiresAt]);

  useEffect(() => {
    if (!socket || !params.messageId) return;
    const handler = (payload: { messageId: string; latitude: number; longitude: number; isLive: boolean }) => {
      if (payload.messageId !== params.messageId) return;
      setCoords({ latitude: payload.latitude, longitude: payload.longitude });
      setIsLive(payload.isLive);
      setLastUpdatedAt(Date.now());
      mapRef.current?.animateToRegion(
        { latitude: payload.latitude, longitude: payload.longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 },
        400
      );
    };
    socket.on("chat_location_update", handler);
    return () => { socket.off("chat_location_update", handler); };
  }, [socket, params.messageId]);

  const stopSharing = async () => {
    if (!params.chatKey || !params.messageId) return;
    endLiveShare(params.messageId);
    try {
      await chatsApi.stopLive(params.chatKey, params.messageId);
      setIsLive(false);
    } catch (err: any) {
      alert(t("couldntShareLocation"), apiError(err).message);
    }
  };

  const openInMaps = () => {
    if (!hasCoords) return;
    const query = `${coords.latitude},${coords.longitude}`;
    const url = Platform.select({
      ios: `maps:0,0?q=${query}`,
      android: `geo:0,0?q=${query}`,
      default: `https://www.google.com/maps/search/?api=1&query=${query}`,
    });
    Linking.openURL(url as string).catch(() => {
      Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${query}`);
    });
  };

  const getDirections = () => {
    if (!hasCoords) return;
    const destination = `${coords.latitude},${coords.longitude}`;
    const url = Platform.select({
      ios: `maps:0,0?daddr=${destination}&dirflg=d`,
      android: `google.navigation:q=${destination}`,
      default: `https://www.google.com/maps/dir/?api=1&destination=${destination}`,
    });
    Linking.openURL(url as string).catch(() => {
      Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${destination}`);
    });
  };

  const secondsAgo = Math.max(0, Math.round((Date.now() - lastUpdatedAt) / 1000));
  const minutesLeft = expiresAt ? Math.max(0, Math.ceil((expiresAt - Date.now()) / 60000)) : null;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {hasCoords ? (
        <MapView
          ref={mapRef}
          style={{ flex: 1 }}
          provider={PROVIDER_DEFAULT}
          initialRegion={{ latitude: coords.latitude, longitude: coords.longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 }}
        >
          <Marker coordinate={coords} title={params.label || t("liveLocationLabel")} />
        </MapView>
      ) : (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}>
          <Text style={{ color: theme.textSecondary, textAlign: "center" }}>{t("couldntLoadLocation")}</Text>
        </View>
      )}

      <Pressable onPress={() => router.back()} style={[styles.back, { backgroundColor: theme.surface }]}>
        <Text style={{ color: theme.textPrimary, ...textScale("h3") }}>←</Text>
      </Pressable>

      {isLive && (
        <View style={[styles.topLiveBadge, { backgroundColor: theme.accent }]}>
          <View style={styles.liveDot} />
          <Text style={styles.topLiveBadgeText}>
            {minutesLeft != null ? t("liveEndsInTemplate").replace("{min}", String(minutesLeft)) : t("liveLabel")}
          </Text>
        </View>
      )}

      <View style={[styles.sheet, { backgroundColor: theme.surface }]}>
        <View style={{ flexDirection: rowDir, alignItems: "center" }}>
          <Icon name="location" size="large" color={theme.accent} />
          <Text style={[typography.bodyBold, { color: theme.textPrimary, flexShrink: 1, ...(isRTL ? { marginRight: 8 } : { marginLeft: 8 }) }]} numberOfLines={2}>
            {params.label || t("liveLocationLabel")}
          </Text>
        </View>
        {hasCoords && (
          <Text style={[typography.caption, { color: theme.textSecondary, marginTop: 4 }]}>
            {isLive ? t("updatedSecondsAgoTemplate").replace("{sec}", String(secondsAgo)) : `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`}
          </Text>
        )}
        {!isLive && params.isLive === "1" && (
          <Text style={[typography.caption, { color: theme.textSecondary, marginTop: 2 }]}>{t("liveLocationEndedCaption")}</Text>
        )}
        <View style={{ flexDirection: rowDir, marginTop: 14 }}>
          <Pressable onPress={openInMaps} disabled={!hasCoords} style={[styles.actionBtn, { backgroundColor: theme.surfaceAlt, ...(isRTL ? { marginLeft: 10 } : { marginRight: 10 }), opacity: hasCoords ? 1 : 0.5 }]}>
            <Text style={{ color: theme.textPrimary, fontFamily: sansWeight("bold") }}>{t("openInMaps")}</Text>
          </Pressable>
          <Pressable onPress={getDirections} disabled={!hasCoords} style={[styles.actionBtn, { backgroundColor: theme.buttonBottom, opacity: hasCoords ? 1 : 0.5 }]}>
            <Text style={{ color: "#fff", fontFamily: sansWeight("bold") }}>{t("getDirections")}</Text>
          </Pressable>
        </View>
        {isLive && isMine && (
          <Pressable onPress={stopSharing} style={[styles.actionBtn, { marginTop: 10, borderWidth: 1, borderColor: theme.accent }]}>
            <Text style={{ color: theme.accent, fontFamily: sansWeight("bold") }}>{t("stopSharingLabel")}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  back: { position: "absolute", top: 56, left: 20, width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  topLiveBadge: { position: "absolute", top: 56, right: 20, flexDirection: "row", alignItems: "center", borderRadius: radii.pill, paddingHorizontal: 12, paddingVertical: 8 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#fff", marginRight: 6 },
  topLiveBadgeText: { color: "#fff", ...textStyle("bodySmall", "bold") },
  sheet: { position: "absolute", bottom: 0, left: 0, right: 0, borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, padding: 20, paddingBottom: 36 },
  actionBtn: { flex: 1, height: 46, borderRadius: BUTTON_RADIUS, alignItems: "center", justifyContent: "center" },
});
