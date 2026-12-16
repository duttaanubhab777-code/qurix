import { cloudinary, isCloudinaryConfigured } from "../config/cloudinary.js";
import { logger } from "../config/logger.js";
import { Question } from "../models/question.model.js";
import { Passage } from "../models/passage.model.js";
import { Test } from "../models/test.model.js";

const collectContentPublicIds = (content, targetSet) => {
  if (!content || !Array.isArray(content.assets)) return;
  for (const asset of content.assets) {
    if (asset?.publicId && typeof asset.publicId === "string") {
      targetSet.add(asset.publicId.trim());
    }
  }
};

/**
 * Extracts all Cloudinary publicIds referenced by a Question or Passage document.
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
 * B1: Filters a list of publicIds down to ONLY those with zero remaining references
 * in any Question or Passage document (preventing data loss for shared/copied assets).
 */
export const filterUnreferencedPublicIds = async (
  publicIds = [],
  { excludeQuestionId = null, excludePassageId = null } = {}
) => {
  const uniqueIds = [...new Set(publicIds.filter((id) => typeof id === "string" && id.trim()).map((id) => id.trim()))];
  if (uniqueIds.length === 0) return [];

  const qFilter = {
    $or: [
      { "content.assets.publicId": { $in: uniqueIds } },
      { "options.content.assets.publicId": { $in: uniqueIds } },
      { "solution.content.assets.publicId": { $in: uniqueIds } },
    ],
  };
  if (excludeQuestionId) {
    qFilter._id = { $ne: excludeQuestionId };
  }

  const pFilter = { "content.assets.publicId": { $in: uniqueIds } };
  if (excludePassageId) {
    pFilter._id = { $ne: excludePassageId };
  }

  const tFilter = {
    $or: [
      { "questionSnapshots.contentSnapshot.assets.publicId": { $in: uniqueIds } },
      { "questionSnapshots.optionsSnapshot.content.assets.publicId": { $in: uniqueIds } },
      { "questionSnapshots.solutionSnapshot.content.assets.publicId": { $in: uniqueIds } },
      { "passageSnapshots.contentSnapshot.assets.publicId": { $in: uniqueIds } },
    ],
  };

  const [referencingQuestions, referencingPassages, referencingTests] = await Promise.all([
    Question.find(qFilter)
      .select("content.assets.publicId options.content.assets.publicId +solution")
      .lean(),
    Passage.find(pFilter).select("content.assets.publicId").lean(),
    Test.find(tFilter)
      .select(
        "questionSnapshots.contentSnapshot.assets.publicId questionSnapshots.optionsSnapshot.content.assets.publicId +questionSnapshots.solutionSnapshot passageSnapshots.contentSnapshot.assets.publicId"
      )
      .lean(),
  ]);

  const stillReferenced = new Set();
  for (const q of referencingQuestions) {
    for (const id of extractAssetPublicIds(q)) {
      stillReferenced.add(id);
    }
  }
  for (const p of referencingPassages) {
    for (const id of extractAssetPublicIds(p)) {
      stillReferenced.add(id);
    }
  }
  for (const t of referencingTests) {
    if (Array.isArray(t.questionSnapshots)) {
      for (const qs of t.questionSnapshots) {
        collectContentPublicIds(qs?.contentSnapshot, stillReferenced);
        if (Array.isArray(qs?.optionsSnapshot)) {
          for (const opt of qs.optionsSnapshot) {
            collectContentPublicIds(opt?.content, stillReferenced);
          }
        }
        if (qs?.solutionSnapshot?.content) {
          collectContentPublicIds(qs.solutionSnapshot.content, stillReferenced);
        }
      }
    }
    if (Array.isArray(t.passageSnapshots)) {
      for (const ps of t.passageSnapshots) {
        collectContentPublicIds(ps?.contentSnapshot, stillReferenced);
      }
    }
  }

  return uniqueIds.filter((id) => !stillReferenced.has(id));
};

/**
 * Permanently destroys a single Cloudinary asset by publicId.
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
 * Destroys multiple Cloudinary publicIds.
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
 * B1: Reference-counted cleanup of assets removed during an update.
 * Only destroys publicIds that are no longer referenced by ANY question or passage.
 */
export const cleanupReplacedAssets = async (
  previousIds = [],
  nextIds = [],
  options = {}
) => {
  const nextSet = new Set(nextIds.filter(Boolean));
  const removedIds = previousIds.filter((id) => id && !nextSet.has(id));
  if (removedIds.length === 0) return { destroyed: 0, retainedShared: 0 };

  const safeToDestroy = await filterUnreferencedPublicIds(removedIds, options);
  const retainedShared = removedIds.length - safeToDestroy.length;

  if (safeToDestroy.length === 0) {
    return { destroyed: 0, retainedShared };
  }

  const res = await destroyAssetsByPublicIds(safeToDestroy);
  return { ...res, retainedShared };
};
