type Router = { push: (href: any) => void };
import { conversationsApi, ConversationKind, Side } from "../api/conversations";
import { errorMessage } from "../organizations/wizard";

/**
 * Opens (or creates) the conversation about one blood request, trip or hospital request
 * and moves to it. The server decides whether this person may talk about it; a refusal
 * comes back as a readable message for an alert.
 */
export async function openConversation(
  router: Router,
  kind: ConversationKind,
  refId: string,
  as: Side | null,
  onError: (message: string) => void,
  fallback: string,
): Promise<void> {
  try {
    const conv = await conversationsApi.open(kind, refId, as);
    router.push({ pathname: "/conversation/[id]", params: as === "org" ? { id: conv.id, as: "org" } : { id: conv.id } } as any);
  } catch (err) {
    onError(errorMessage(err, fallback));
  }
}
