import { useCallback, useEffect, useState } from "react";
import {
  PermissionState,
  PermissionType,
  checkAndRequestPermission,
  getPermissionStatus,
  onAppForeground,
  openAppSettings,
} from "../services/permissionService";

/**
 * Live permission state for a feature screen. Re-reads the state when the app
 * returns to the foreground, so a permission revoked (or re-enabled) in system
 * Settings is picked up without any navigation or auth side effects.
 *
 *   const { state, request, openSettings } = usePermission("location");
 *   if (state === "blocked") -> show "Enable location in Settings" + openSettings
 */
export function usePermission(type: PermissionType) {
  const [state, setState] = useState<PermissionState>("undetermined");

  const refresh = useCallback(async () => {
    setState(await getPermissionStatus(type));
  }, [type]);

  useEffect(() => {
    refresh();
    return onAppForeground(refresh);
  }, [refresh]);

  const request = useCallback(async () => {
    const next = await checkAndRequestPermission(type);
    setState(next);
    return next;
  }, [type]);

  return { state, granted: state === "granted", request, refresh, openSettings: openAppSettings };
}
