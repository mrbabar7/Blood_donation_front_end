import { useEffect, useRef } from "react";
import { useRouter } from "expo-router";
import { useAuth } from "../context/AuthContext";
import { useRole } from "../context/RoleContext";
import { resetTo, signedInStart } from "./stackReset";

/**
 * For the guest and login pages. Someone already signed in who arrives here (a link, an
 * old notification) goes to their own start page. It decides once, when the page opens,
 * so it never competes with a login that is being completed on the page.
 */
export function useSignedOutOnly(): void {
  const router = useRouter();
  const { booting, token } = useAuth();
  const { role, loadingRole } = useRole();
  const decided = useRef(false);

  useEffect(() => {
    if (decided.current || booting || (token && loadingRole)) return;
    decided.current = true;
    if (token) void signedInStart(role).then((href) => resetTo(router, href));
  }, [booting, token, role, loadingRole, router]);
}
