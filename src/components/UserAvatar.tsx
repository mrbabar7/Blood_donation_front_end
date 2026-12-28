import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, StyleProp, ViewStyle, PixelRatio } from "react-native";
import { Image } from "expo-image";
import { useDesign } from "../theme/redesign";
import { F } from "../theme/fonts";
import { thumbnailUrl } from "../utils/imageUrl";
import { AVATAR_TINTS, avatarTintIndex, getInitials } from "../utils/initials";
import { isDeletedAccount } from "../utils/deletedAccount";
import { useShownName } from "../hooks/useShownName";
import Icon from "./Icon";

/**
 * Single, reusable avatar for the whole app (Profile, Edit Profile, drawer,
 * donor/seeker headers, chat list + detail, request / donor cards ...).
 *
 *  - Renders the person's photo when there is a valid URL (the canonical
 *    `profilePicture` field the backend returns), otherwise their initial.
 *  - Uses expo-image, which caches on disk + in memory, so photos don't
 *    re-download on every screen and don't flicker when lists re-render. A new
 *    URL (photo changed) is a new cache key, so the fresh photo is fetched.
 *  - The initial is drawn underneath while the photo loads (placeholder) and
 *    permanently if the photo is missing, broken or expired.
 */

export type AvatarUser = {
  name?: string | null;
  fullName?: string | null;
  profilePicture?: string | null;
  photoURL?: string | null;
};

export type UserAvatarProps = {
  /** Anything carrying a name and/or `profilePicture` (e.g. the auth user, a donor, a seeker). */
  user?: AvatarUser | null;
  /** Explicit photo URL — wins over `user.profilePicture`. */
  uri?: string | null;
  /** Explicit name for the initial — wins over `user.name`. */
  name?: string | null;
  size?: number;
  /** Corner radius. Defaults to a full circle. */
  radius?: number;
  fontSize?: number;
  backgroundColor?: string;
  textColor?: string;
  style?: StyleProp<ViewStyle>;
};

// URLs that already failed to load this session — remembered across remounts so
// a list re-render doesn't retry (and flash) a dead/expired link every time.
// A changed URL is a different string, so a freshly uploaded photo still loads.
const failedUris = new Set<string>();

/** Returns a loadable image URL, or "" when the value isn't usable. */
export function normalizePhotoUrl(value?: string | null): string {
  if (typeof value !== "string") return "";
  const s = value.trim();
  return /^(https?:\/\/|file:\/\/|data:image\/)/i.test(s) ? s : "";
}

export function getInitial(name?: string | null): string {
  const s = (name ?? "").trim();
  return s ? s.charAt(0).toUpperCase() : "?";
}

export default function UserAvatar({
  user,
  uri,
  name,
  size = 38,
  radius,
  fontSize,
  backgroundColor,
  textColor,
  style,
}: UserAvatarProps) {
  const d = useDesign();
  const photo = normalizePhotoUrl(uri ?? user?.profilePicture ?? user?.photoURL);
  const label = name ?? user?.name ?? user?.fullName ?? "";
  const shown = useShownName();
  // No initials for someone without an account
  const deleted = isDeletedAccount(label);

  const [failed, setFailed] = useState(() => (photo ? failedUris.has(photo) : false));
  const [loaded, setLoaded] = useState(false);
  // A resized thumbnail is requested when the host supports it; if that exact URL fails
  // (e.g. the host restricts transformations) the original is tried once before giving up.
  const [useOriginal, setUseOriginal] = useState(false);

  // New URL (e.g. the user just changed their photo) -> start fresh.
  useEffect(() => {
    setFailed(photo ? failedUris.has(photo) : false);
    setLoaded(false);
    setUseOriginal(false);
  }, [photo]);

  const source = photo ? (useOriginal ? photo : thumbnailUrl(photo, size, PixelRatio.get())) : "";

  const showImage = !!photo && !failed;
  // New design: two-letter initials on a soft deterministic tint (unless the caller picked colours).
  const tint = AVATAR_TINTS[avatarTintIndex(label)];
  const initials = label.trim() ? getInitials(label) : getInitial(label);
  const fs = fontSize ?? Math.max(10, Math.round(size * (initials.length > 1 ? 0.34 : 0.4)));

  return (
    <View
      accessibilityLabel={shown(label) || undefined}
      style={[
        {
          width: size,
          height: size,
          borderRadius: radius ?? size / 2,
          overflow: "hidden",
          backgroundColor: backgroundColor ?? (deleted ? d.canvasAlt : d.dark ? tint.bg + "40" : tint.bg),
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
    >
      {deleted ? <Icon name="person-outline" size={Math.round(size * 0.5)} color={d.muted} /> : (!showImage || !loaded) && (
        <Text
          style={{
            fontFamily: F.sansSemi,
            fontSize: fs,
            lineHeight: Math.round(fs * 1.3),
            color: textColor ?? (d.dark ? "#E8F5F2" : tint.fg),
          }}
        >
          {initials}
        </Text>
      )}
      {showImage && (
        <Image
          source={{ uri: source }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={120}
          recyclingKey={source}
          onLoad={() => setLoaded(true)}
          onError={() => {
            if (source !== photo) {
              setUseOriginal(true); // the resized URL failed: fall back to the original once
              return;
            }
            failedUris.add(photo);
            setFailed(true);
          }}
        />
      )}
    </View>
  );
}
