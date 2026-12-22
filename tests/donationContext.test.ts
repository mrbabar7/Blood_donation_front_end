// Run with:  node --experimental-strip-types --test tests/donationContext.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import {
  chatPhotoSource,
  donationStepKey,
  showsRequestCard,
  // @ts-ignore TS5097: node runs the .ts file directly
} from "../src/chat/donationContext.ts";

test("lifecycle steps use the main lifecycle labels; others use chat text", () => {
  assert.deepEqual(donationStepKey("donation_agreed"), { key: "lcStDonationAgreed", org: false });
  assert.deepEqual(donationStepKey("locked"), { key: "lcStLocked", org: false });
  assert.deepEqual(donationStepKey("donor_marked_donated"), { key: "dsStepDonorDonated", org: true });
  assert.deepEqual(donationStepKey("lifecycle_v2_something"), { key: "dsStepUpdated", org: true });
});

test("private photos load with the token; old public links load as before", () => {
  assert.deepEqual(chatPhotoSource("https://res.cloudinary.com/x/a.jpg", "https://api", "tk"), { uri: "https://res.cloudinary.com/x/a.jpg" });
  assert.deepEqual(chatPhotoSource("file:///local.jpg", "https://api", null), { uri: "file:///local.jpg" });
  assert.deepEqual(chatPhotoSource("/chat/r1/image/abc", "https://api", "tk"), { uri: "https://api/chat/r1/image/abc", headers: { Authorization: "Bearer tk" } });
  assert.deepEqual(chatPhotoSource("/chat/r1/image/abc", "https://api", null), { uri: "" });
});

test("new-engine requests leave the status to the lifecycle screens", () => {
  assert.equal(showsRequestCard({ engine: "v2" }), false);
  assert.equal(showsRequestCard({ engine: "legacy", status: "locked" }), true);
  assert.equal(showsRequestCard(null), false);
});
