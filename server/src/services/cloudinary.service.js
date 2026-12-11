import { cloudinary, isCloudinaryConfigured } from "../config/cloudinary.js";
import { logger } from "../config/logger.js";

const collectContentPublicIds = (content, targetSet) => {
  if (!content || !Array.isArray(content.assets)) return;
  for (const asset of content.assets) {
    if (asset?.publicId && typeof asset.publicId === "string") {
      targetSet.add(asset.publicId.trim());
    }
  }
};

/**
 * একটি Question বা Passage ডকুমেন্ট থেকে সমস্ত Cloudinary publicId সংগ্রহ করে।
 */
export const extractAssetPublicIds = (doc) => {
  const ids = new Set();
  if (!doc) return [];

  collectContentPublicIds(doc.content, ids);

  if (Array.isArray(doc.options)) {
    for (const opt of doc.options) {
      collectContentPublicIds(opt?.content, ids);
    }
  }

  if (doc.solution?.content) {
    collectContentPublicIds(doc.solution.content, ids);
  }

  return [...ids];
};

/**
 * একটি Cloudinary অ্যাসেট publicId দিয়ে স্থায়ীভাবে ডিলিট করে (Zero-Waste)।
 */
export const destroyAssetByPublicId = async (publicId, resourceType = "image") => {
  if (!publicId || typeof publicId !== "string") return { skipped: true };
  if (!isCloudinaryConfigured()) {
    logger.debug({ publicId }, "Cloudinary not configured; skipping asset destroy");
    return { skipped: true };
  }

  try {
    const result = await cloudinary.uploader.destroy(publicId.trim(), {
      resource_type: resourceType,
      invalidate: true,
    });
    return result;
  } catch (err) {
    logger.warn({ err, publicId }, "Failed to destroy Cloudinary asset");
    return { error: true };
  }
};

/**
 * একাধিক Cloudinary publicId একসাথে ডিলিট করে।
 */
export const destroyAssetsByPublicIds = async (publicIds = [], resourceType = "image") => {
  const uniqueIds = [...new Set(publicIds.filter((id) => typeof id === "string" && id.trim()))];
  if (uniqueIds.length === 0) return { destroyed: 0 };

  if (!isCloudinaryConfigured()) {
    logger.debug(
      { count: uniqueIds.length },
      "Cloudinary not configured; skipping batch asset destroy"
    );
    return { destroyed: 0, skipped: true };
  }

  const results = await Promise.allSettled(
    uniqueIds.map((publicId) => destroyAssetByPublicId(publicId, resourceType))
  );

  const destroyed = results.filter(
    (r) => r.status === "fulfilled" && !r.value?.error && !r.value?.skipped
  ).length;

  return { destroyed, attempted: uniqueIds.length };
};

/**
 * আপডেট/রিপ্লেসের সময় যে পুরোনো ছবিগুলো বাদ পড়েছে, শুধু সেগুলোই Cloudinary থেকে মুছে ফেলে।
 */
export const cleanupReplacedAssets = async (previousIds = [], nextIds = []) => {
  const nextSet = new Set(nextIds.filter(Boolean));
  const removedIds = previousIds.filter((id) => id && !nextSet.has(id));
  if (removedIds.length === 0) return { destroyed: 0 };

  return destroyAssetsByPublicIds(removedIds);
};
