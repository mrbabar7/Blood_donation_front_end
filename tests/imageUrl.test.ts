import test from "node:test";
import assert from "node:assert/strict";
import { avatarBucket, thumbnailUrl } from "../src/utils/imageUrl.ts";

const C = "https://res.cloudinary.com/demo/image/upload/v1712345678/blood/avatars/abc.jpg";

test("buckets round UP so the picture is never blurry, capped at 512", () => {
  assert.equal(avatarBucket(38, 3), 128);
  assert.equal(avatarBucket(38, 2), 96);
  assert.equal(avatarBucket(80, 3), 256);
  assert.equal(avatarBucket(500, 3), 512);
  assert.equal(avatarBucket(38, 5), 128, "pixel ratio capped at 3");
});
test("a versioned Cloudinary URL gets a sized, auto-format transformation", () =>
  assert.equal(thumbnailUrl(C, 38, 3), "https://res.cloudinary.com/demo/image/upload/c_fill,g_auto,w_128,h_128,q_auto,f_auto/v1712345678/blood/avatars/abc.jpg"));
test("already-transformed, non-Cloudinary, local and data URLs are untouched", () => {
  const t = "https://res.cloudinary.com/demo/image/upload/w_50/v1/a.jpg";
  for (const u of [t, "https://example.com/a.jpg", "file:///tmp/a.jpg", "data:image/png;base64,AAA", "https://firebasestorage.googleapis.com/v0/b/x/o/a.jpg", "http://res.cloudinary.com/demo/image/upload/v1/a.jpg"])
    assert.equal(thumbnailUrl(u, 38, 3), u);
});
