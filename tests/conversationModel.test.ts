// Run with:  node --experimental-strip-types --test tests/conversationModel.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import {
  contextRoute,
  newClientId,
  previewOf,
  reportReasonKey,
  senderRoleKey,
  writeBlockKey,
  // @ts-ignore TS5097: node runs the .ts file directly
} from "../src/chat/conversationModel.ts";

test("client ids are unique and url-safe", () => {
  const ids = new Set(Array.from({ length: 500 }, () => newClientId()));
  assert.equal(ids.size, 500);
  for (const id of ids) assert.match(id, /^[a-z0-9-]{8,64}$/);
});

test("text keys fall back safely", () => {
  assert.equal(writeBlockKey("CLOSED_BY_PLATFORM"), "convBlock_CLOSED_BY_PLATFORM");
  assert.equal(writeBlockKey("SOMETHING_NEW"), "convBlock_CLOSED");
  assert.equal(writeBlockKey(null), null);
  assert.equal(senderRoleKey("dispatcher"), "roleDispatcher");
  assert.equal(senderRoleKey("unknown"), "convRoleStaff");
  assert.equal(reportReasonKey("scam"), "convReport_scam");
  assert.equal(reportReasonKey("<script>"), "convReport_other");
  assert.deepEqual(previewOf(null), { key: "convNoMessages", text: "" });
  assert.deepEqual(previewOf({ type: "image", text: "", side: "org" }), { key: "convPreviewPhoto", text: "" });
  assert.deepEqual(previewOf({ type: "text", text: "Hi", side: "org" }), { key: null, text: "Hi" });
});

test("context links map to app screens and reject anything else", () => {
  const id = "a".repeat(24);
  assert.deepEqual(contextRoute(`/organization/dispatch/${id}?id=${"b".repeat(24)}`), {
    pathname: "/organization/dispatch/[orgId]",
    params: { orgId: id, id: "b".repeat(24) },
  });
  assert.deepEqual(contextRoute(`/hospital-request/${id}`), { pathname: "/hospital-request/[id]", params: { id } });
  assert.deepEqual(contextRoute(`/blood-request/${id}`), { pathname: "/blood-request/[id]", params: { id } });
  assert.deepEqual(contextRoute(`/organization/blood-requests/${id}?id=${id}&branchId=${id}`), { pathname: "/organization/blood-requests/[orgId]", params: { orgId: id, id, branchId: id } });
  assert.equal(contextRoute("https://evil.example/x"), null);
  assert.equal(contextRoute("/organization/team/abc"), null);
});
