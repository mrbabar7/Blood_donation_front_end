// Run with:  node --experimental-strip-types --import ./tests/mocks/chat/register.mjs --test tests/notificationRoutingCard.test.mjs
// Phase 1 Step 7: new Request Lifecycle notifications open the card (Q-NOT-6, Q-NOT-7).
import test from "node:test";
import assert from "node:assert/strict";
import {
  parseCardNotificationPayload,
  enqueueNotificationTap,
  takeNextNotificationTap,
  clearPendingNotificationTaps,
  cardTarget,
} from "../src/utils/notificationRouting.ts";

const CARD = "c".repeat(24);
const NOTE = "d".repeat(24);

test("parses the new-engine payload (push data and inbox row data)", () => {
  assert.deepEqual(parseCardNotificationPayload({ engine: "v2", cardId: CARD, event: "accepted" }), { cardId: CARD });
  assert.deepEqual(parseCardNotificationPayload({ engine: "v2", params: { cardId: CARD } }), { cardId: CARD });
  assert.deepEqual(parseCardNotificationPayload({ engine: "v2", params: JSON.stringify({ cardId: CARD }), notificationId: NOTE }), { cardId: CARD, notificationId: NOTE });
});

test("rejects legacy, malformed and foreign payloads", () => {
  assert.equal(parseCardNotificationPayload(null), null);
  assert.equal(parseCardNotificationPayload({ cardId: CARD }), null);
  assert.equal(parseCardNotificationPayload({ engine: "v2", cardId: "../../x" }), null);
  assert.equal(parseCardNotificationPayload({ type: "request_accepted", role: "seeker", requestId: CARD, requestType: "direct" }), null);
});

test("a new-engine tap is queued as a card tap and opens the card screen", () => {
  clearPendingNotificationTaps();
  assert.equal(enqueueNotificationTap({ engine: "v2", cardId: CARD, event: "rem_t3", notificationId: NOTE }, "inbox"), true);
  const tap = takeNextNotificationTap();
  assert.equal(tap?.kind, "card");
  assert.deepEqual(tap.card, { cardId: CARD, notificationId: NOTE });
  assert.deepEqual(cardTarget(CARD), { pathname: "/lifecycle/card/[cardId]", params: { cardId: CARD } });
});

test("the same tap arriving twice (expo + FCM) is queued once; legacy taps still route as before", () => {
  clearPendingNotificationTaps();
  enqueueNotificationTap({ engine: "v2", cardId: CARD, event: "accepted" }, "push");
  enqueueNotificationTap({ engine: "v2", cardId: CARD, event: "accepted" }, "push");
  assert.equal(takeNextNotificationTap()?.kind, "card");
  assert.equal(takeNextNotificationTap(), undefined);
  assert.equal(enqueueNotificationTap({ type: "request_accepted", role: "seeker", requestId: "e".repeat(24), requestType: "direct" }, "push"), true);
  assert.equal(takeNextNotificationTap()?.kind, "request");
});

test("a Streak campaign notification opens the campaign screen", () => {
  const REQ = "e".repeat(24);
  const p = parseCardNotificationPayload({ engine: "v2", screen: "Campaign", event: "campaign_decision", requestId: REQ, params: { requestId: REQ }, notificationId: NOTE });
  assert.deepEqual(p, { cardId: "", campaignId: REQ, notificationId: NOTE });
  assert.deepEqual(cardTarget(p.cardId, p.campaignId), { pathname: "/lifecycle/campaign/[requestId]", params: { requestId: REQ } });
  assert.equal(parseCardNotificationPayload({ engine: "v2", screen: "Campaign", requestId: "bad" }), null);
});
