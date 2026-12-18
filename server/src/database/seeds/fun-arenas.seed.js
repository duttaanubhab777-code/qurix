import { pathToFileURL } from "node:url";
import { connectDatabase, disconnectDatabase } from "../../config/database.js";
import { logger } from "../../config/logger.js";
import { FunArena } from "../../models/fun-arena.model.js";

export const FUN_ARENA_SEEDS = [
  {
    name: "Marvel Studios",
    slug: "marvel-studios",
    icon: "🛡️",
    accent: "red",
    tagline: "MCU movies, Disney+ series, Infinity Saga & Multiverse lore",
    order: 1,
    spotlights: [
      { title: "Iron Man", slug: "iron-man", kind: "movie", year: 2008, order: 1 },
      { title: "The Incredible Hulk", slug: "the-incredible-hulk", kind: "movie", year: 2008, order: 2 },
      { title: "Iron Man 2", slug: "iron-man-2", kind: "movie", year: 2010, order: 3 },
      { title: "Thor", slug: "thor", kind: "movie", year: 2011, order: 4 },
      { title: "Captain America: The First Avenger", slug: "captain-america-the-first-avenger", kind: "movie", year: 2011, order: 5 },
      { title: "The Avengers", slug: "the-avengers", kind: "movie", year: 2012, order: 6 },
      { title: "Iron Man 3", slug: "iron-man-3", kind: "movie", year: 2013, order: 7 },
      { title: "Thor: The Dark World", slug: "thor-the-dark-world", kind: "movie", year: 2013, order: 8 },
      { title: "Captain America: The Winter Soldier", slug: "captain-america-the-winter-soldier", kind: "movie", year: 2014, order: 9 },
      { title: "Guardians of the Galaxy", slug: "guardians-of-the-galaxy", kind: "movie", year: 2014, order: 10 },
      { title: "Avengers: Age of Ultron", slug: "avengers-age-of-ultron", kind: "movie", year: 2015, order: 11 },
      { title: "Ant-Man", slug: "ant-man", kind: "movie", year: 2015, order: 12 },
      { title: "Captain America: Civil War", slug: "captain-america-civil-war", kind: "movie", year: 2016, order: 13 },
      { title: "Doctor Strange", slug: "doctor-strange", kind: "movie", year: 2016, order: 14 },
      { title: "Spider-Man: Homecoming", slug: "spider-man-homecoming", kind: "movie", year: 2017, order: 15 },
      { title: "Black Panther", slug: "black-panther", kind: "movie", year: 2018, order: 16 },
      { title: "Avengers: Infinity War", slug: "avengers-infinity-war", kind: "movie", year: 2018, order: 17 },
      { title: "Avengers: Endgame", slug: "avengers-endgame", kind: "movie", year: 2019, order: 18 },
      { title: "Loki", slug: "loki", kind: "series", year: 2021, order: 19 },
      { title: "WandaVision", slug: "wandavision", kind: "series", year: 2021, order: 20 },
      { title: "General MCU", slug: "general-mcu", kind: "topic", year: null, order: 21 },
    ],
  },
  {
    name: "Cricket",
    slug: "cricket",
    icon: "🏏",
    accent: "green",
    tagline: "Formats, IPL thrillers, World Cups, stats & legends",
    order: 2,
    spotlights: [
      { title: "T20", slug: "t20", kind: "format", year: null, order: 1 },
      { title: "Test", slug: "test", kind: "format", year: null, order: 2 },
      { title: "ODI", slug: "odi", kind: "format", year: null, order: 3 },
      { title: "IPL", slug: "ipl", kind: "tournament", year: null, order: 4 },
      { title: "World Cup", slug: "world-cup", kind: "tournament", year: null, order: 5 },
      { title: "Asia Cup", slug: "asia-cup", kind: "tournament", year: null, order: 6 },
      { title: "Records & Stats", slug: "records-and-stats", kind: "topic", year: null, order: 7 },
      { title: "Legends", slug: "legends", kind: "topic", year: null, order: 8 },
    ],
  },
  {
    name: "Anime",
    slug: "anime",
    icon: "🌸",
    accent: "pink",
    tagline: "Shonen classics, arcs, characters & studio masterpieces",
    order: 3,
    spotlights: [
      { title: "Naruto", slug: "naruto", kind: "series", year: 2002, order: 1 },
      { title: "One Piece", slug: "one-piece", kind: "series", year: 1999, order: 2 },
      { title: "Attack on Titan", slug: "attack-on-titan", kind: "series", year: 2013, order: 3 },
      { title: "Demon Slayer", slug: "demon-slayer", kind: "series", year: 2019, order: 4 },
      { title: "Jujutsu Kaisen", slug: "jujutsu-kaisen", kind: "series", year: 2020, order: 5 },
      { title: "Death Note", slug: "death-note", kind: "series", year: 2006, order: 6 },
    ],
  },
  {
    name: "Football",
    slug: "football",
    icon: "⚽",
    accent: "blue",
    tagline: "FIFA World Cup, Champions League, clubs & iconic goals",
    order: 4,
    spotlights: [
      { title: "FIFA World Cup", slug: "fifa-world-cup", kind: "tournament", year: null, order: 1 },
      { title: "UEFA Champions League", slug: "uefa-champions-league", kind: "tournament", year: null, order: 2 },
      { title: "Premier League", slug: "premier-league", kind: "tournament", year: null, order: 3 },
      { title: "La Liga", slug: "la-liga", kind: "tournament", year: null, order: 4 },
      { title: "Indian Football", slug: "indian-football", kind: "topic", year: null, order: 5 },
    ],
  },
  {
    name: "Music & Movies",
    slug: "movies-music",
    icon: "🎧",
    accent: "violet",
    tagline: "Cinema, soundtracks, Bengali & Indian classics, global hits",
    order: 5,
    spotlights: [
      { title: "Bollywood", slug: "bollywood", kind: "topic", year: null, order: 1 },
      { title: "Hollywood", slug: "hollywood", kind: "topic", year: null, order: 2 },
      { title: "Bengali Cinema", slug: "bengali-cinema", kind: "topic", year: null, order: 3 },
      { title: "Soundtracks & Artists", slug: "soundtracks-and-artists", kind: "topic", year: null, order: 4 },
    ],
  },
  {
    name: "Pop Culture & Fun",
    slug: "pop-culture-fun",
    icon: "🎉",
    accent: "amber",
    tagline: "Memes, gaming, comics & trending internet trivia",
    order: 6,
    spotlights: [
      { title: "Gaming", slug: "gaming", kind: "topic", year: null, order: 1 },
      { title: "Comics & Superheroes", slug: "comics-superheroes", kind: "comic", year: null, order: 2 },
      { title: "TV & Streaming", slug: "tv-streaming", kind: "series", year: null, order: 3 },
      { title: "Internet & Memes", slug: "internet-memes", kind: "topic", year: null, order: 4 },
    ],
  },
  {
    name: "General Knowledge",
    slug: "general-knowledge",
    icon: "🧠",
    accent: "cyan",
    tagline: "Everyday facts, India GK, current affairs & rapid-fire trivia",
    order: 7,
    spotlights: [
      { title: "India GK", slug: "india-gk", kind: "topic", year: null, order: 1 },
      { title: "World GK", slug: "world-gk", kind: "topic", year: null, order: 2 },
      { title: "Awards & Firsts", slug: "awards-firsts", kind: "topic", year: null, order: 3 },
      { title: "Current Affairs", slug: "current-affairs", kind: "topic", year: null, order: 4 },
    ],
  },
  {
    name: "Science & Tech",
    slug: "science-tech",
    icon: "🔬",
    accent: "cyan",
    tagline: "Space missions, inventions, AI, gadgets & everyday science",
    order: 8,
    spotlights: [
      { title: "Space & ISRO", slug: "space-isro", kind: "topic", year: null, order: 1 },
      { title: "AI & Computing", slug: "ai-computing", kind: "topic", year: null, order: 2 },
      { title: "Inventions", slug: "inventions", kind: "topic", year: null, order: 3 },
      { title: "Nature & Wildlife", slug: "nature-wildlife", kind: "topic", year: null, order: 4 },
    ],
  },
  {
    name: "Puzzles & Riddles",
    slug: "puzzles-riddles",
    icon: "🧩",
    accent: "amber",
    tagline: "Brain teasers, logic traps, pattern sequences & lateral thinking",
    order: 9,
    spotlights: [
      { title: "Logic Puzzles", slug: "logic-puzzles", kind: "topic", year: null, order: 1 },
      { title: "Word & Riddles", slug: "word-riddles", kind: "topic", year: null, order: 2 },
      { title: "Number Patterns", slug: "number-patterns", kind: "topic", year: null, order: 3 },
    ],
  },
  {
    name: "History & World",
    slug: "history-geo",
    icon: "🌍",
    accent: "green",
    tagline: "Civilizations, capitals, landmarks & turning points in history",
    order: 10,
    spotlights: [
      { title: "Indian History", slug: "indian-history", kind: "topic", year: null, order: 1 },
      { title: "World History", slug: "world-history", kind: "topic", year: null, order: 2 },
      { title: "Geography & Capitals", slug: "geography-capitals", kind: "topic", year: null, order: 3 },
      { title: "Mythology", slug: "mythology", kind: "topic", year: null, order: 4 },
    ],
  },
];

/**
 * Idempotent seed: upserts arenas by slug; NEVER overwrites spotlights an admin
 * already edited — merges by spotlight slug and only appends missing ones.
 */
export const seedFunArenas = async () => {
  let arenasCreated = 0;
  let spotlightsAdded = 0;

  for (const seed of FUN_ARENA_SEEDS) {
    const existing = await FunArena.findOne({ slug: seed.slug });
    if (!existing) {
      await FunArena.create({
        ...seed,
        isActive: true,
        spotlights: seed.spotlights.map((sp) => ({ ...sp, isActive: true })),
      });
      arenasCreated += 1;
      spotlightsAdded += seed.spotlights.length;
    } else {
      const existingSlugs = new Set((existing.spotlights || []).map((s) => s.slug));
      let added = 0;
      for (const sp of seed.spotlights) {
        if (!existingSlugs.has(sp.slug)) {
          existing.spotlights.push({ ...sp, isActive: true });
          existingSlugs.add(sp.slug);
          added += 1;
        }
      }
      if (added > 0) {
        await existing.save();
        spotlightsAdded += added;
      }
    }
  }

  return {
    arenasSeeded: FUN_ARENA_SEEDS.length,
    arenasCreated,
    spotlightsAdded,
  };
};

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  (async () => {
    try {
      await connectDatabase();
      const result = await seedFunArenas();
      logger.info(result, "Fun arenas seeded successfully");
    } catch (err) {
      logger.error({ err }, "Fun arena seeding failed");
      process.exitCode = 1;
    } finally {
      await disconnectDatabase();
    }
  })();
}
