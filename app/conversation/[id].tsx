import React from "react";
import { useLocalSearchParams } from "expo-router";
import RequireAuth from "../../src/components/RequireAuth";
import ConversationScreen from "../../src/components/chat/ConversationScreen";

/** A chat about a blood request, ambulance or hospital request. `as=org`: as the organization's staff. */
export default function ServiceChat() {
  const { id, as, peerName, peerPhoto } = useLocalSearchParams<{ id: string; as?: string; peerName?: string; peerPhoto?: string }>();
  const key = `${as === "org" ? "o" : "s"}_${id}`;
  return (
    <RequireAuth>
      <ConversationScreen key={key} chatKey={key} name={peerName} photo={peerPhoto} />
    </RequireAuth>
  );
}
