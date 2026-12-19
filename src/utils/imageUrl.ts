// Avatar thumbnails (pure; tested in tests/imageUrl.test.ts).
//
// New profile photos live on Cloudinary, which can resize on the fly. A 38 px avatar used
// to download the full uploaded image (often 1-3 MB straight from a phone camera). Asking
// Cloudinary for a size that matches the avatar (rounded UP to a few fixed buckets so the
// same photo is reused from the cache across screens) cuts that to a few KB.
//
// Only URLs of the exact shape  https://res.cloudinary.com/<cloud>/image/upload/v<digits>/...
// are rewritten - i.e. versioned URLs with NO transformation yet. Anything else (legacy
// local uploads, Firebase URLs, file://, data:) is returned untouched.
const CLOUDINARY_UPLOAD = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(v\d+\/.+)$/;
const BUCKETS = [64, 96, 128, 192, 256, 384, 512];

export function avatarBucket(cssSize: number, pixelRatio: number): number {
  const want = Math.max(1, cssSize) * Math.min(Math.max(pixelRatio, 1), 3);
  return BUCKETS.find((b) => b >= want) ?? BUCKETS[BUCKETS.length - 1];
}

export function thumbnailUrl(url: string, cssSize: number, pixelRatio: number): string {
  const m = CLOUDINARY_UPLOAD.exec(url);
  if (!m) return url;
  const px = avatarBucket(cssSize, pixelRatio);
  return `${m[1]}c_fill,g_auto,w_${px},h_${px},q_auto,f_auto/${m[2]}`;
}
