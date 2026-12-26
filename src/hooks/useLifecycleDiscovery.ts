// Discovery card buttons (UI/UX D): View profile, Send request / Open request. `method`:
// the request type chosen in Guided Search. It travels with the donor, also through the
// donor's profile, so the request opens in that type; without one the request asks.
// `preselect`: only for Seeker Home's donor cards, the type already selected there.
import { useMemo } from "react";
import { useRouter } from "expo-router";
import type { DonorRowLifecycle } from "../components/DonorRow";
import type { StartMethod } from "../utils/lifecycleStartMethod";

export function useLifecycleDiscovery(method?: StartMethod | null, city?: string | null, preselect?: StartMethod): DonorRowLifecycle {
  const router = useRouter();
  return useMemo(() => {
    const kept = { ...(method ? { method } : {}), ...(city ? { city } : {}) };
    return {
      onViewProfile: (donor) => router.push({ pathname: "/donor-profile/[id]", params: { id: donor._id, ...kept } }),
      onSend: (donor) =>
        router.push({
          pathname: "/lifecycle/new",
          params: { bloodGroup: donor.bloodType ?? "", donors: JSON.stringify([{ id: donor._id, name: donor.fullName ?? "" }]), ...(preselect ? { preselect } : {}), ...kept },
        }),
      onOpenCard: (cardId) => router.push({ pathname: "/lifecycle/card/[cardId]", params: { cardId } }),
    };
  }, [router, method, city, preselect]);
}
