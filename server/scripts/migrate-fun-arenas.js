import { pathToFileURL } from "node:url";
import { connectDatabase, disconnectDatabase } from "../src/config/database.js";
import { logger } from "../src/config/logger.js";
import { FunArena } from "../src/models/fun-arena.model.js";
import { Question } from "../src/models/question.model.js";
import { QUESTION_DOMAINS } from "../src/constants/question.constants.js";
import { FUN_ARENA_SEEDS } from "../src/database/seeds/fun-arenas.seed.js";

const prettifySlug = (slug) =>
  String(slug || "")
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

/**
 * Idempotent migration:
 * For every distinct categorySlug found on existing NON_ACADEMIC questions that
 * has no FunArena document yet, create one (using matching seed metadata if
 * available, otherwise prettified slug with default icon/accent).
 * Guarantees zero orphaned categories (including "marvel-studios").
 */
export const migrateFunArenas = async () => {
  const distinctSlugs = await Question.distinct("categorySlug", {
    domain: QUESTION_DOMAINS.NON_ACADEMIC,
    categorySlug: { $nin: [null, ""] },
  });

  const seedBySlug = new Map(FUN_ARENA_SEEDS.map((s) => [s.slug, s]));
  let created = 0;
  let existingCount = 0;

  for (const rawSlug of distinctSlugs) {
    const slug = String(rawSlug || "").trim().toLowerCase();
    if (!slug) continue;

    const exists = await FunArena.exists({ slug });
    if (exists) {
      existingCount += 1;
      continue;
    }

    const seed = seedBySlug.get(slug);
    if (seed) {
      await FunArena.create({
        ...seed,
        isActive: true,
        spotlights: seed.spotlights.map((sp) => ({ ...sp, isActive: true })),
      });
    } else {
      await FunArena.create({
        name: prettifySlug(slug) || slug,
        slug,
        icon: "🎯",
        accent: "violet",
        tagline: "",
        order: 100,
        isActive: true,
        spotlights: [],
      });
    }
    created += 1;
  }

  return {
    distinctCategories: distinctSlugs.length,
    created,
    alreadyExisted: existingCount,
  };
};

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  (async () => {
    try {
      await connectDatabase();
      const result = await migrateFunArenas();
      logger.info(result, "Fun arenas migration completed");
    } catch (err) {
      logger.error({ err }, "Fun arenas migration failed");
      process.exitCode = 1;
    } finally {
      await disconnectDatabase();
    }
  })();
}
