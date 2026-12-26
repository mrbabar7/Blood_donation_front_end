import React from "react";
import { useLocalSearchParams } from "expo-router";
import RequireAuth from "../../src/components/RequireAuth";
import ConversationScreen from "../../src/components/chat/ConversationScreen";

/** The chat of one blood request between its donor and its seeker. */
export default function RequestChat() {
  const { requestId, peerName, peerPhoto } = useLocalSearchParams<{ requestId: string; peerName?: string; peerPhoto?: string }>();
  const key = `r_${requestId}`;
  return (
    <RequireAuth>
      <ConversationScreen key={key} chatKey={key} name={peerName} photo={peerPhoto} />
    </RequireAuth>
  );
}
