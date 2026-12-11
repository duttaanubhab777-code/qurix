import { pathToFileURL } from "node:url";
import { connectDatabase, disconnectDatabase } from "../../config/database.js";
import { logger } from "../../config/logger.js";
import { Subject } from "../../models/subject.model.js";
import { Chapter } from "../../models/chapter.model.js";
import { slugify } from "../../utils/sanitize.js";

const SUBJECT_SEEDS = [
  { name: "Physics", slug: "physics", code: "PHY" },
  { name: "Chemistry", slug: "chemistry", code: "CHEM" },
  { name: "Mathematics", slug: "mathematics", code: "MATH" },
  { name: "Biology", slug: "biology", code: "BIO" },
  { name: "English", slug: "english", code: "ENG" },
  { name: "Bengali", slug: "bengali", code: "BEN" },
  { name: "Computer Science", slug: "computer-science", code: "CS" },
  { name: "General Knowledge", slug: "general-knowledge", code: "GK" },
  { name: "Reasoning & Aptitude", slug: "reasoning-aptitude", code: "REAS" },
  { name: "Pop Culture & Fun", slug: "pop-culture-fun", code: "FUN" },
];

const CHAPTER_SEEDS_BY_SUBJECT_CODE = {
  PHY: [
    {
      title: "Units and Measurements",
      classLevels: ["11"],
      term: null,
      order: 1,
      topics: ["Dimensional Analysis", "Significant Figures", "Error Analysis"],
    },
    {
      title: "Kinematics",
      classLevels: ["11"],
      term: null,
      order: 2,
      topics: ["Motion in a Straight Line", "Projectile Motion", "Relative Velocity"],
    },
    {
      title: "Laws of Motion",
      classLevels: ["11"],
      term: null,
      order: 3,
      topics: ["Newton's Laws", "Friction", "Circular Motion Dynamics"],
    },
    {
      title: "Work, Energy and Power",
      classLevels: ["11"],
      term: null,
      order: 4,
      topics: ["Work-Energy Theorem", "Conservation of Mechanical Energy", "Collisions"],
    },
    {
      title: "Rotational Motion",
      classLevels: ["11"],
      term: null,
      order: 5,
      topics: ["Moment of Inertia", "Torque and Angular Momentum", "Rolling Motion"],
    },
    {
      title: "Electrostatics",
      classLevels: ["12"],
      term: "SEM_3",
      order: 6,
      topics: ["Coulomb's Law", "Gauss's Law", "Electric Potential and Capacitance"],
    },
    {
      title: "Current Electricity",
      classLevels: ["12"],
      term: "SEM_3",
      order: 7,
      topics: ["Ohm's Law and Drift Velocity", "Kirchhoff's Laws", "Wheatstone Bridge and Potentiometer"],
    },
    {
      title: "Ray Optics and Optical Instruments",
      classLevels: ["12"],
      term: "SEM_4",
      order: 8,
      topics: ["Reflection and Refraction", "Lens Maker's Formula", "Prism and Optical Instruments"],
    },
    {
      title: "Modern Physics",
      classLevels: ["12"],
      term: "SEM_4",
      order: 9,
      topics: ["Photoelectric Effect", "Bohr's Atomic Model", "Nuclear Physics and Radioactivity"],
    },
  ],
  CHEM: [
    {
      title: "Atomic Structure",
      classLevels: ["11"],
      term: null,
      order: 1,
      topics: ["Bohr Model", "Quantum Numbers", "Electronic Configuration"],
    },
    {
      title: "Chemical Bonding and Molecular Structure",
      classLevels: ["11"],
      term: null,
      order: 2,
      topics: ["VSEPR Theory", "Hybridization", "Molecular Orbital Theory"],
    },
    {
      title: "Chemical Thermodynamics",
      classLevels: ["11"],
      term: null,
      order: 3,
      topics: ["First Law of Thermodynamics", "Enthalpy and Hess's Law", "Gibbs Free Energy"],
    },
    {
      title: "Equilibrium",
      classLevels: ["11"],
      term: null,
      order: 4,
      topics: ["Chemical Equilibrium", "Le Chatelier's Principle", "Ionic Equilibrium and pH"],
    },
    {
      title: "Solutions",
      classLevels: ["12"],
      term: "SEM_3",
      order: 5,
      topics: ["Raoult's Law", "Colligative Properties", "Van't Hoff Factor"],
    },
    {
      title: "Electrochemistry",
      classLevels: ["12"],
      term: "SEM_3",
      order: 6,
      topics: ["Nernst Equation", "Conductance and Kohlrausch's Law", "Faraday's Laws of Electrolysis"],
    },
    {
      title: "Coordination Compounds",
      classLevels: ["12"],
      term: "SEM_4",
      order: 7,
      topics: ["IUPAC Nomenclature", "Isomerism", "Crystal Field Theory"],
    },
    {
      title: "Haloalkanes and Haloarenes",
      classLevels: ["12"],
      term: "SEM_4",
      order: 8,
      topics: ["SN1 and SN2 Mechanisms", "Elimination Reactions", "Nucleophilic Substitution in Haloarenes"],
    },
  ],
  MATH: [
    {
      title: "Sets, Relations and Functions",
      classLevels: ["11", "12"],
      term: null,
      order: 1,
      topics: ["Set Operations", "Equivalence Relations", "Types of Functions and Inverse"],
    },
    {
      title: "Complex Numbers and Quadratic Equations",
      classLevels: ["11"],
      term: null,
      order: 2,
      topics: ["Argand Plane and Modulus", "De Moivre's Theorem", "Nature and Location of Roots"],
    },
    {
      title: "Permutations and Combinations",
      classLevels: ["11"],
      term: null,
      order: 3,
      topics: ["Fundamental Principle of Counting", "Circular Permutations", "Binomial Coefficients"],
    },
    {
      title: "Coordinate Geometry",
      classLevels: ["11"],
      term: null,
      order: 4,
      topics: ["Straight Lines", "Circles", "Parabola, Ellipse and Hyperbola"],
    },
    {
      title: "Matrices and Determinants",
      classLevels: ["12"],
      term: "SEM_3",
      order: 5,
      topics: ["Matrix Operations", "Properties of Determinants", "System of Linear Equations"],
    },
    {
      title: "Continuity and Differentiability",
      classLevels: ["12"],
      term: "SEM_3",
      order: 6,
      topics: ["Limits and Continuity", "Chain Rule and Implicit Differentiation", "Mean Value Theorems"],
    },
    {
      title: "Integral Calculus",
      classLevels: ["12"],
      term: "SEM_4",
      order: 7,
      topics: ["Indefinite Integration", "Definite Integrals and Properties", "Area Under Curves"],
    },
    {
      title: "Vectors and 3D Geometry",
      classLevels: ["12"],
      term: "SEM_4",
      order: 8,
      topics: ["Dot and Cross Product", "Lines in 3D Space", "Planes and Shortest Distance"],
    },
    {
      title: "Probability",
      classLevels: ["12"],
      term: "SEM_4",
      order: 9,
      topics: ["Conditional Probability", "Bayes' Theorem", "Random Variables and Distributions"],
    },
  ],
  BIO: [
    {
      title: "Cell: The Unit of Life",
      classLevels: ["11"],
      term: null,
      order: 1,
      topics: ["Prokaryotic and Eukaryotic Cells", "Cell Organelles", "Cell Cycle and Division"],
    },
    {
      title: "Human Physiology",
      classLevels: ["11"],
      term: null,
      order: 2,
      topics: ["Breathing and Exchange of Gases", "Body Fluids and Circulation", "Neural Control and Coordination"],
    },
    {
      title: "Genetics and Evolution",
      classLevels: ["12"],
      term: "SEM_3",
      order: 3,
      topics: ["Mendelian Inheritance", "Molecular Basis of Inheritance", "Mechanisms of Evolution"],
    },
    {
      title: "Biotechnology and Its Applications",
      classLevels: ["12"],
      term: "SEM_4",
      order: 4,
      topics: ["Recombinant DNA Technology", "PCR and Gel Electrophoresis", "Transgenic Organisms"],
    },
  ],
  GK: [
    {
      title: "Indian History and Culture",
      classLevels: [],
      term: null,
      order: 1,
      topics: ["Ancient India", "Indian Freedom Movement", "Art and Heritage"],
    },
    {
      title: "Indian Polity and Geography",
      classLevels: [],
      term: null,
      order: 2,
      topics: ["Constitution of India", "Rivers and Mountain Systems", "States and Capitals"],
    },
    {
      title: "Science and Technology Trivia",
      classLevels: [],
      term: null,
      order: 3,
      topics: ["ISRO and Space Missions", "Everyday Science", "Inventions and Discoveries"],
    },
  ],
};

export const seedSubjectsAndChapters = async () => {
  const subjectMap = new Map();

  for (const item of SUBJECT_SEEDS) {
    const subject = await Subject.findOneAndUpdate(
      { code: item.code },
      {
        $set: {
          name: item.name,
          slug: item.slug,
          code: item.code,
          isActive: true,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    subjectMap.set(subject.code, subject);
  }

  let chapterCount = 0;

  for (const [subjectCode, chapters] of Object.entries(CHAPTER_SEEDS_BY_SUBJECT_CODE)) {
    const subject = subjectMap.get(subjectCode);
    if (!subject) continue;

    for (const ch of chapters) {
      const chapterSlug = slugify(ch.title);
      const topics = (ch.topics || []).map((title) => ({
        title,
        slug: slugify(title),
      }));

      await Chapter.findOneAndUpdate(
        { subjectId: subject._id, slug: chapterSlug },
        {
          $set: {
            subjectId: subject._id,
            title: ch.title,
            slug: chapterSlug,
            classLevels: ch.classLevels || [],
            term: ch.term ?? null,
            order: ch.order ?? 0,
            topics,
            isActive: true,
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
      chapterCount += 1;
    }
  }

  logger.info(
    { subjectsSeeded: subjectMap.size, chaptersSeeded: chapterCount },
    "Subjects and chapters seeded successfully"
  );

  return {
    subjectsSeeded: subjectMap.size,
    chaptersSeeded: chapterCount,
    subjectMap,
  };
};

const isDirectRun =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  try {
    await connectDatabase();
    await seedSubjectsAndChapters();
  } catch (err) {
    logger.error({ err }, "Failed to seed subjects and chapters");
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}
