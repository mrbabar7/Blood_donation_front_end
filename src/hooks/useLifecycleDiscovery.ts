// Discovery card buttons for the new request engine (UI/UX D): View profile,
// Send request / Open request. Returns undefined while the server says the
// legacy engine is in use, so DonorRow keeps its existing buttons.
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "expo-router";
import { fetchRequestEngine, type RequestEngine } from "../api/requests";
import { getAddTarget } from "../utils/lifecycleAddTarget";
import { getStartMethod } from "../utils/lifecycleStartMethod";
import type { DonorRowLifecycle } from "../components/DonorRow";

export function useLifecycleDiscovery(): DonorRowLifecycle | undefined {
  const router = useRouter();
  const [engine, setEngine] = useState<RequestEngine>("legacy");
  useEffect(() => {
    let alive = true;
    fetchRequestEngine().then((e) => alive && setEngine(e));
    return () => {
      alive = false;
    };
  }, []);

  return useMemo(() => {
    if (engine !== "v2") return undefined;
    return {
      onViewProfile: (donor) => router.push({ pathname: "/donor-profile/[id]", params: { id: donor._id } }),
      onSend: (donor) => {
        const target = getAddTarget(donor.bloodType);
        const method = target ? null : getStartMethod();
        router.push({
          pathname: "/lifecycle/new",
          params: {
            donorId: donor._id,
            donorName: donor.fullName ?? "",
            bloodGroup: donor.bloodType ?? "",
            ...(target ? { requestId: target.requestId } : {}),
            ...(method ? { method } : {}),
          },
        });
      },
      onOpenCard: (cardId) => router.push({ pathname: "/lifecycle/card/[cardId]", params: { cardId } }),
    };
  }, [engine, router]);
}
