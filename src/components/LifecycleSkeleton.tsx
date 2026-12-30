// The request screens while their data is on the way: the shape of the request card, of the
// list and of a request with Units, with nothing in them that could be read as real.
import React from "react";
import { View } from "react-native";
import Skeleton, { SkeletonGroup } from "./Skeleton";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";

const Panel = ({ children, padding = 14 }: { children: React.ReactNode; padding?: number }) => {
  const d = useDesign();
  return <View style={{ backgroundColor: d.surface, borderWidth: 1, borderColor: d.border, borderRadius: 20, overflow: "hidden", padding, gap: 12 }}>{children}</View>;
};

function CardShape() {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const row = isRTL ? "row-reverse" : "row";
  return (
    <Panel padding={0}>
      <View style={{ flexDirection: row, justifyContent: "space-between", backgroundColor: d.segment, paddingHorizontal: 14, paddingVertical: 12 }}>
        <Skeleton width="38%" height={15} />
        <Skeleton width="22%" height={15} />
      </View>
      <View style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 12 }}>
        <View style={{ flexDirection: row, alignItems: "center", gap: 10 }}>
          <Skeleton width={42} height={42} radius={21} />
          <View style={{ flex: 1, gap: 8, alignItems: isRTL ? "flex-end" : "flex-start" }}>
            <Skeleton width="55%" height={15} />
            <Skeleton width="80%" height={11} />
          </View>
        </View>
        <Skeleton height={6} />
        <Skeleton height={36} radius={12} />
        <View style={{ flexDirection: row, gap: 8 }}>
          <Skeleton height={44} radius={22} style={{ flex: 1 }} />
          <Skeleton height={44} radius={22} style={{ flex: 1 }} />
        </View>
      </View>
    </Panel>
  );
}

/** One request, or the requests of a list. */
export function RequestCardsSkeleton({ count = 1 }: { count?: number }) {
  return (
    <SkeletonGroup testID="lc-loading" style={{ gap: 12 }}>
      {Array.from({ length: count }, (_, i) => <CardShape key={i} />)}
    </SkeletonGroup>
  );
}

/** A Streak or an Appointment: its summary, then its Units. */
export function RequestPageSkeleton() {
  const { isRTL } = useLanguage();
  return (
    <SkeletonGroup testID="lc-loading" style={{ padding: 16, gap: 14 }}>
      <Panel>
        <View style={{ gap: 12, alignItems: isRTL ? "flex-end" : "flex-start" }}>
          <Skeleton width="34%" height={13} />
          <Skeleton width="58%" height={26} />
          <Skeleton height={10} />
          <Skeleton height={52} radius={12} />
          <Skeleton height={46} radius={23} />
        </View>
      </Panel>
      <CardShape />
      <CardShape />
    </SkeletonGroup>
  );
}
