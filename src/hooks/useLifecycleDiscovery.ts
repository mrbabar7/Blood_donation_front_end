// Discovery card buttons (UI/UX D): View profile, Send request / Open request.
import { useMemo } from "react";
import { useRouter } from "expo-router";
import { getAddTarget } from "../utils/lifecycleAddTarget";
import { getStartMethod } from "../utils/lifecycleStartMethod";
import type { DonorRowLifecycle } from "../components/DonorRow";

export function useLifecycleDiscovery(): DonorRowLifecycle {
  const router = useRouter();
  return useMemo(
    () => ({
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
    }),
    [router],
  );
}
