import React, { useEffect, useRef } from "react";
import { useRouter } from "expo-router";
import { useAuth } from "../context/AuthContext";
import ScreenLoader from "./ScreenLoader";
import { goToLogin } from "../navigation/stackReset";

// Route guard for screens that belong to the authenticated area. The root
// stack has no built-in auth middleware, so a protected screen opened by deep
// link / direct navigation without a session would otherwise render with the
// authenticated chrome. Wrap the screen's default export with this component:
//
//   - while the stored session is still being read, or while the redirect is
//     happening, a neutral loader is shown (never the protected UI);
//   - once there is no session, the visitor is sent to `redirectTo`;
//   - once a session has been seen it stays admitted, so a normal logout
//     (which navigates on its own) is never raced by this guard.
export default function RequireAuth({
  children,
  redirectTo = "/login",
}: {
  children: React.ReactNode;
  redirectTo?: any;
}) {
  const router = useRouter();
  const { booting, token, unconfirmed } = useAuth();
  const admitted = useRef(false);

  if (!booting && token) admitted.current = true;
  // While the session waits to be confirmed, OfflineGate shows the offline page instead
  const blocked = !booting && !token && !unconfirmed && !admitted.current;

  useEffect(() => {
    if (!blocked) return;
    if (redirectTo === "/login") goToLogin(router);
    else router.replace(redirectTo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocked]);

  if (admitted.current) return <>{children}</>;
  return <ScreenLoader />;
}
