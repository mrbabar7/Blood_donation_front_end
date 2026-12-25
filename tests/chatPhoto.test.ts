// Run with:  node --experimental-strip-types --test tests/chatPhoto.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import {
  chatPhotoSource,
  // @ts-ignore TS5097: node runs the .ts file directly
} from "../src/chat/chatPhoto.ts";

test("private photos load with the token; old public links load as before", () => {
  assert.deepEqual(chatPhotoSource("https://res.cloudinary.com/x/a.jpg", "https://api", "tk"), { uri: "https://res.cloudinary.com/x/a.jpg" });
  assert.deepEqual(chatPhotoSource("file:///local.jpg", "https://api", null), { uri: "file:///local.jpg" });
  assert.deepEqual(chatPhotoSource("/chat/r1/image/abc", "https://api", "tk"), { uri: "https://api/chat/r1/image/abc", headers: { Authorization: "Bearer tk" } });
  assert.deepEqual(chatPhotoSource("/chat/r1/image/abc", "https://api", null), { uri: "" });
});
