import React, { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { usePathname, useRouter } from "expo-router";
import { useAuth } from "../context/AuthContext";
import { resetTo } from "../navigation/stackReset";
import ScreenLoader from "./ScreenLoader";

/** The pages that show nothing of an account and lead to the offline page by themselves. */
const BEFORE_SIGN_IN = ["", "/", "/onboarding", "/permissions", "/offline"];

/**
 * While the saved session waits to be confirmed by the server, every other page is covered and
 * closed for the offline page, however it was opened: a link, a notification or an earlier visit.
 */
export default function OfflineGate() {
  const router = useRouter();
  const pathname = usePathname();
  const { unconfirmed } = useAuth();
  const closed = !!unconfirmed && !BEFORE_SIGN_IN.includes(pathname ?? "");
  useEffect(() => {
    if (closed) resetTo(router, "/offline");
  }, [closed, pathname, router]);
  if (!closed) return null;
  return (
    <View style={StyleSheet.absoluteFill}>
      <ScreenLoader />
    </View>
  );
}
