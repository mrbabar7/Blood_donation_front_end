// A page of an ambulance service or a hospital whose content isn't here yet: its header stands
// at once, with the shape of what comes below it.
import React from "react";
import { View } from "react-native";
import { Card, DetailHeader } from "../components/DesignKit";
import Skeleton from "../components/Skeleton";
import { useDesign } from "../theme/redesign";

export default function OtherLoading({ title, onBack }: { title: string; onBack: () => void }) {
  const d = useDesign();
  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={title} onBack={onBack} />
      <View testID="loading-cards" style={{ padding: 20, gap: 14 }}>
        {[0, 1, 2].map((i) => (
          <Card key={i} style={{ padding: 16, gap: 10 }}>
            <Skeleton width={i % 2 ? "45%" : "60%"} height={18} />
            <Skeleton width="90%" height={13} />
            <Skeleton width="70%" height={13} />
          </Card>
        ))}
      </View>
    </View>
  );
}
