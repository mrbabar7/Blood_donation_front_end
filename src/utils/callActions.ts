import type { Socket } from "socket.io-client";
import type { Router } from "expo-router";

// REQUIREMENT 2 (direct call action on the Chat List screen) reuses the exact
// same call:invite + navigate flow app/chat/[requestId].tsx's own "start
// call" button already uses — pulled out here once so the Chats tab row
// button and the Calls tab's redial button (REQUIREMENT 3) can call it too,
// instead of three separate copies of the same six lines drifting apart.
export const startVoiceCall = (
  socket: Socket | null,
  router: Pick<Router, "push">,
  params: { requestId: string; toUserId: string; toUserName?: string; fromName?: string },
) => {
  if (!socket || !params.toUserId) return;
  socket.emit("call:invite", {
    toUserId: params.toUserId,
    requestId: params.requestId,
    fromName: params.fromName,
  });
  // isCaller: "1" tells the call screen it initiated this call, so it waits
  // for the callee to signal readiness before sending a WebRTC offer — see
  // app/call/[requestId].tsx.
  router.push({
    pathname: "/call/[requestId]",
    params: {
      requestId: params.requestId,
      toUserId: params.toUserId,
      toUserName: params.toUserName,
      isCaller: "1",
    },
  } as any);
};
