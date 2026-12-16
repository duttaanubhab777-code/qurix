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
    { name: "Pop Culture & Fun", slug: "pop-culture-fun", code: "FUN" }
];

/**
 * Complete JEE Main, JEE Advanced, WBJEE, NEET UG, WBCHSE (SEM 1-4) & CBSE Class 11-12 Syllabus
 */
const CHAPTER_SEEDS_BY_SUBJECT_CODE = {
    PHY: [
        // Class 11
        {
            title: "Units and Measurements",
            aliases: ["Units, Dimensions and Error Analysis"],
            classLevels: ["11"],
            term: "SEM_1",
            order: 1,
            topics: [
                "SI Units & Dimensions",
                "Dimensional Analysis",
                "Significant Figures",
                "Error Propagation",
                "Vernier Callipers & Screw Gauge"
            ]
        },
        {
            title: "Kinematics",
            classLevels: ["11"],
            term: "SEM_1",
            order: 2,
            topics: [
                "Motion in a Straight Line",
                "Motion Graphs (x-t, v-t, a-t)",
                "Projectile Motion",
                "Relative Velocity & River-Boat",
                "Uniform & Non-Uniform Circular Motion"
            ]
        },
        {
            title: "Laws of Motion",
            classLevels: ["11"],
            term: "SEM_1",
            order: 3,
            topics: [
                "Newton's Laws & Free Body Diagrams",
                "Pulley & Wedge Constraints",
                "Static & Kinetic Friction",
                "Pseudo Forces",
                "Banking of Roads & Circular Dynamics"
            ]
        },
        {
            title: "Work, Energy and Power",
            classLevels: ["11"],
            term: "SEM_1",
            order: 4,
            topics: [
                "Work by Variable Forces",
                "Work-Energy Theorem",
                "Conservative Forces & Potential Energy",
                "Vertical Circular Motion",
                "Power & Efficiency"
            ]
        },
        {
            title: "Centre of Mass and Collisions",
            classLevels: ["11"],
            term: "SEM_1",
            order: 5,
            topics: [
                "Centre of Mass of Continuous Bodies",
                "Conservation of Linear Momentum",
                "Elastic & Inelastic Collisions",
                "Oblique Collisions",
                "Variable Mass & Rocket Propulsion"
            ]
        },
        {
            title: "Rotational Motion",
            classLevels: ["11"],
            term: "SEM_2",
            order: 6,
            topics: [
                "Moment of Inertia & Parallel/Perpendicular Axes",
                "Torque & Angular Acceleration",
                "Angular Momentum Conservation",
                "Pure Rolling Motion",
                "Toppling & Instantaneous Axis of Rotation"
            ]
        },
        {
            title: "Gravitation",
            classLevels: ["11"],
            term: "SEM_2",
            order: 7,
            topics: [
                "Newton's Law of Gravitation",
                "Variation of g with Altitude & Depth",
                "Gravitational Field & Potential",
                "Kepler's Laws",
                "Orbital & Escape Velocity"
            ]
        },
        {
            title: "Mechanical Properties of Solids",
            classLevels: ["11"],
            term: "SEM_2",
            order: 8,
            topics: [
                "Stress-Strain Curve",
                "Young's, Bulk & Shear Modulus",
                "Elastic Potential Energy",
                "Poisson's Ratio"
            ]
        },
        {
            title: "Mechanical Properties of Fluids",
            classLevels: ["11"],
            term: "SEM_2",
            order: 9,
            topics: [
                "Hydrostatic Pressure & Pascal's Law",
                "Archimedes Principle & Buoyancy",
                "Bernoulli's Equation & Venturimeter",
                "Viscosity & Stokes' Law",
                "Surface Tension & Capillarity"
            ]
        },
        {
            title: "Thermal Properties of Matter",
            classLevels: ["11"],
            term: "SEM_2",
            order: 10,
            topics: [
                "Thermal Expansion",
                "Calorimetry & Phase Change",
                "Heat Conduction & Thermal Resistance",
                "Radiation, Stefan-Boltzmann & Wien's Law",
                "Newton's Law of Cooling"
            ]
        },
        {
            title: "Kinetic Theory of Gases",
            classLevels: ["11"],
            term: "SEM_2",
            order: 11,
            topics: [
                "Ideal Gas Equation",
                "RMS, Average & Most Probable Speeds",
                "Degrees of Freedom & Equipartition",
                "Mean Free Path"
            ]
        },
        {
            title: "Thermodynamics",
            classLevels: ["11"],
            term: "SEM_2",
            order: 12,
            topics: [
                "First Law of Thermodynamics",
                "Isothermal, Adiabatic, Isobaric & Isochoric Processes",
                "Polytropic Processes",
                "Carnot Engine & Efficiency",
                "Second Law & Entropy"
            ]
        },
        {
            title: "Oscillations (SHM)",
            classLevels: ["11"],
            term: "SEM_2",
            order: 13,
            topics: [
                "Equations & Energy in SHM",
                "Spring-Block Systems",
                "Simple & Physical Pendulum",
                "Angular SHM",
                "Damped & Forced Oscillations"
            ]
        },
        {
            title: "Waves and Acoustics",
            classLevels: ["11"],
            term: "SEM_2",
            order: 14,
            topics: [
                "Travelling Waves on Strings",
                "Speed of Sound & Laplace Correction",
                "Superposition & Standing Waves",
                "Organ Pipes & Resonance",
                "Beats & Doppler Effect"
            ]
        },
        // Class 12
        {
            title: "Electric Charges and Fields",
            classLevels: ["12"],
            term: "SEM_3",
            order: 15,
            topics: [
                "Coulomb's Law & Superposition",
                "Electric Field of Continuous Charges",
                "Electric Dipole in Uniform Field",
                "Electric Flux & Gauss's Law"
            ]
        },
        {
            title: "Electrostatic Potential and Capacitance",
            classLevels: ["12"],
            term: "SEM_3",
            order: 16,
            topics: [
                "Electric Potential & Equipotential Surfaces",
                "Potential Energy of Charge Systems",
                "Conductors & Electrostatic Shielding",
                "Parallel Plate, Spherical & Cylindrical Capacitors",
                "Dielectrics & RC Circuits"
            ]
        },
        {
            title: "Current Electricity",
            classLevels: ["12"],
            term: "SEM_3",
            order: 17,
            topics: [
                "Drift Velocity & Ohm's Law",
                "Combination of Resistors & Symmetry",
                "Kirchhoff's Laws & Nodal Analysis",
                "Cells, EMF & Internal Resistance",
                "Wheatstone Bridge, Meter Bridge & Potentiometer"
            ]
        },
        {
            title: "Moving Charges and Magnetism",
            classLevels: ["12"],
            term: "SEM_3",
            order: 18,
            topics: [
                "Biot-Savart Law",
                "Ampere's Circuital Law",
                "Lorentz Force & Motion in B-Field",
                "Force & Torque on Current Loop",
                "Moving Coil Galvanometer, Ammeter & Voltmeter"
            ]
        },
        {
            title: "Magnetism and Matter",
            classLevels: ["12"],
            term: "SEM_3",
            order: 19,
            topics: [
                "Bar Magnet & Magnetic Dipole",
                "Earth's Magnetism",
                "Dia, Para & Ferromagnetic Materials",
                "Hysteresis Loop"
            ]
        },
        {
            title: "Electromagnetic Induction",
            classLevels: ["12"],
            term: "SEM_3",
            order: 20,
            topics: [
                "Faraday's & Lenz's Laws",
                "Motional EMF & Rotating Rod",
                "Induced Electric Field",
                "Self & Mutual Inductance",
                "LR Circuits & Energy in Magnetic Field"
            ]
        },
        {
            title: "Alternating Current",
            classLevels: ["12"],
            term: "SEM_3",
            order: 21,
            topics: [
                "RMS & Average Values",
                "Phasors & Pure R, L, C Circuits",
                "Series LCR Resonance & Quality Factor",
                "Power Factor & Wattless Current",
                "Transformers"
            ]
        },
        {
            title: "Electromagnetic Waves",
            classLevels: ["12"],
            term: "SEM_4",
            order: 22,
            topics: [
                "Displacement Current & Maxwell's Equations",
                "Properties & Energy Density of EM Waves",
                "Electromagnetic Spectrum"
            ]
        },
        {
            title: "Ray Optics and Optical Instruments",
            classLevels: ["12"],
            term: "SEM_4",
            order: 23,
            topics: [
                "Plane & Spherical Mirrors",
                "Refraction, TIR & Apparent Depth",
                "Lens Maker's Formula & Lens Combinations",
                "Prism & Dispersion",
                "Microscope & Telescope"
            ]
        },
        {
            title: "Wave Optics",
            classLevels: ["12"],
            term: "SEM_4",
            order: 24,
            topics: [
                "Huygens Principle",
                "Young's Double Slit Experiment (YDSE)",
                "Thin Film Interference",
                "Single Slit Diffraction & Resolving Power",
                "Polarisation & Brewster's Law"
            ]
        },
        {
            title: "Modern Physics (Dual Nature, Atoms & Nuclei)",
            classLevels: ["12"],
            term: "SEM_4",
            order: 25,
            topics: [
                "Photoelectric Effect",
                "de Broglie Wavelength & Davisson-Germer",
                "Bohr's Atomic Model & Hydrogen Spectrum",
                "X-Rays",
                "Binding Energy, Radioactivity, Fission & Fusion"
            ]
        },
        {
            title: "Semiconductor Electronics",
            classLevels: ["12"],
            term: "SEM_4",
            order: 26,
            topics: [
                "Intrinsic & Extrinsic Semiconductors",
                "p-n Junction Diode & Rectifiers",
                "Zener Diode, LED & Photodiode",
                "Logic Gates (AND, OR, NOT, NAND, NOR, XOR)"
            ]
        }
    ],

    CHEM: [
        // Class 11
        {
            title: "Some Basic Concepts of Chemistry (Mole Concept)",
            classLevels: ["11"],
            term: "SEM_1",
            order: 1,
            topics: [
                "Mole Concept & Molar Mass",
                "Stoichiometry & Limiting Reagent",
                "Empirical & Molecular Formula",
                "Concentration Terms (M, m, N, ppm)",
                "Eudiometry & Equivalent Weight"
            ]
        },
        {
            title: "Atomic Structure",
            classLevels: ["11"],
            term: "SEM_1",
            order: 2,
            topics: [
                "Bohr Model & Atomic Spectra",
                "Photoelectric Effect & de Broglie",
                "Heisenberg Uncertainty Principle",
                "Quantum Numbers & Orbitals",
                "Electronic Configuration & Hund/Aufbau/Pauli Rules"
            ]
        },
        {
            title: "Classification of Elements and Periodicity",
            classLevels: ["11"],
            term: "SEM_1",
            order: 3,
            topics: [
                "Atomic & Ionic Radii",
                "Ionisation Enthalpy",
                "Electron Gain Enthalpy",
                "Electronegativity & Periodic Trends"
            ]
        },
        {
            title: "Chemical Bonding and Molecular Structure",
            classLevels: ["11"],
            term: "SEM_1",
            order: 4,
            topics: [
                "Lewis Structures & Formal Charge",
                "VSEPR Theory & Molecular Geometry",
                "Hybridisation & Valence Bond Theory",
                "Molecular Orbital Theory (MOT)",
                "Dipole Moment, Fajan's Rule & Hydrogen Bonding"
            ]
        },
        {
            title: "Chemical Thermodynamics",
            classLevels: ["11"],
            term: "SEM_2",
            order: 5,
            topics: [
                "First Law & Enthalpy",
                "Thermochemistry & Hess's Law",
                "Bond Enthalpy",
                "Entropy & Second/Third Laws",
                "Gibbs Free Energy & Spontaneity"
            ]
        },
        {
            title: "Equilibrium (Chemical & Ionic)",
            classLevels: ["11"],
            term: "SEM_2",
            order: 6,
            topics: [
                "Kp, Kc & Reaction Quotient",
                "Le Chatelier's Principle",
                "Acids, Bases & pH Calculations",
                "Buffer Solutions & Henderson Equation",
                "Salt Hydrolysis & Solubility Product (Ksp)"
            ]
        },
        {
            title: "Redox Reactions",
            classLevels: ["11"],
            term: "SEM_2",
            order: 7,
            topics: [
                "Oxidation Number Rules",
                "Balancing Redox Equations",
                "Disproportionation & Comproportionation",
                "Redox Titrations & n-Factor"
            ]
        },
        {
            title: "General Organic Chemistry (GOC)",
            classLevels: ["11"],
            term: "SEM_2",
            order: 8,
            topics: [
                "IUPAC Nomenclature",
                "Structural & Stereoisomerism",
                "Inductive, Resonance, Hyperconjugation & Mesomeric Effects",
                "Carbocations, Carbanions & Free Radicals",
                "Acidity, Basicity & Aromaticity"
            ]
        },
        {
            title: "Hydrocarbons",
            classLevels: ["11"],
            term: "SEM_2",
            order: 9,
            topics: [
                "Alkanes & Conformations",
                "Alkenes & Markovnikov/Anti-Markovnikov Addition",
                "Ozonolysis",
                "Alkynes",
                "Benzene & Electrophilic Aromatic Substitution"
            ]
        },
        // Class 12
        {
            title: "Solutions",
            classLevels: ["12"],
            term: "SEM_3",
            order: 10,
            topics: [
                "Henry's Law & Raoult's Law",
                "Ideal & Non-Ideal Solutions (Azeotropes)",
                "Colligative Properties (RLVP, ΔTb, ΔTf, π)",
                "Van't Hoff Factor & Abnormal Molar Mass"
            ]
        },
        {
            title: "Electrochemistry",
            classLevels: ["12"],
            term: "SEM_3",
            order: 11,
            topics: [
                "Galvanic Cells & Standard Electrode Potential",
                "Nernst Equation & Equilibrium Constant",
                "Molar Conductance & Kohlrausch's Law",
                "Faraday's Laws of Electrolysis",
                "Batteries & Fuel Cells"
            ]
        },
        {
            title: "Chemical Kinetics",
            classLevels: ["12"],
            term: "SEM_3",
            order: 12,
            topics: [
                "Rate Law, Order & Molecularity",
                "Zero & First Order Integrated Equations",
                "Half-Life & Parallel/Sequential Reactions",
                "Arrhenius Equation & Activation Energy",
                "Collision Theory"
            ]
        },
        {
            title: "p-Block Elements",
            classLevels: ["12"],
            term: "SEM_3",
            order: 13,
            topics: [
                "Group 13 & 14 Trends (Boron & Carbon)",
                "Group 15 (Nitrogen & Phosphorus)",
                "Group 16 (Oxygen & Sulphur)",
                "Group 17 (Halogens & Interhalogens)",
                "Group 18 (Noble Gases & Xenon Compounds)"
            ]
        },
        {
            title: "d and f-Block Elements",
            classLevels: ["12"],
            term: "SEM_3",
            order: 14,
            topics: [
                "Transition Metal Properties & Oxidation States",
                "Magnetic Moment & Colour",
                "KMnO4 & K2Cr2O7 Chemistry",
                "Lanthanoid Contraction & Actinoids"
            ]
        },
        {
            title: "Coordination Compounds",
            classLevels: ["12"],
            term: "SEM_4",
            order: 15,
            topics: [
                "Werner's Theory & IUPAC Nomenclature",
                "Structural & Stereoisomerism in Complexes",
                "Valence Bond Theory",
                "Crystal Field Theory (Octahedral & Tetrahedral)",
                "Metal Carbonyls & Synergic Bonding"
            ]
        },
        {
            title: "Haloalkanes and Haloarenes",
            classLevels: ["12"],
            term: "SEM_4",
            order: 16,
            topics: [
                "SN1, SN2 & SNi Mechanisms",
                "E1, E2 & E1cb Elimination",
                "Nucleophilic Substitution in Haloarenes",
                "Grignard Reagents & Polyhalogen Compounds"
            ]
        },
        {
            title: "Alcohols, Phenols and Ethers",
            classLevels: ["12"],
            term: "SEM_4",
            order: 17,
            topics: [
                "Preparation & Dehydration of Alcohols",
                "Lucas, Victor Meyer & Oxidation Tests",
                "Acidity & Electrophilic Reactions of Phenols",
                "Reimer-Tiemann & Kolbe Reactions",
                "Williamson Synthesis & Cleavage of Ethers"
            ]
        },
        {
            title: "Aldehydes, Ketones and Carboxylic Acids",
            classLevels: ["12"],
            term: "SEM_4",
            order: 18,
            topics: [
                "Nucleophilic Addition Reactions",
                "Aldol, Cannizzaro & Perkin Reactions",
                "Haloform, Tollens & Fehling Tests",
                "Clemmensen & Wolff-Kishner Reductions",
                "Carboxylic Acids & HVZ Reaction"
            ]
        },
        {
            title: "Amines and Diazonium Salts",
            classLevels: ["12"],
            term: "SEM_4",
            order: 19,
            topics: [
                "Basicity of Amines (Gas vs Aqueous)",
                "Gabriel Phthalimide & Hoffmann Bromamide",
                "Carbylamine & Hinsberg Tests",
                "Diazonium Salts & Sandmeyer/Coupling Reactions"
            ]
        },
        {
            title: "Biomolecules",
            classLevels: ["12"],
            term: "SEM_4",
            order: 20,
            topics: [
                "Carbohydrates (Glucose, Fructose, Disaccharides)",
                "Amino Acids, Peptides & Proteins",
                "Enzymes & Vitamins",
                "Nucleic Acids (DNA & RNA)"
            ]
        },
        {
            title: "Practical & Analytical Chemistry",
            classLevels: ["11", "12"],
            term: "SEM_4",
            order: 21,
            topics: [
                "Qualitative Salt Analysis (Cations & Anions)",
                "Lassaigne's Test & Functional Group Detection",
                "Volumetric Titrations (Acid-Base & Redox)",
                "Purification & Chromatography"
            ]
        }
    ],

    MATH: [
        // Class 11
        {
            title: "Basic Mathematics and Logarithm",
            aliases: ["Basic Mathematics", "Basic_Mathamatics"],
            classLevels: ["11"],
            term: "SEM_1",
            order: 0,
            topics: [
                "Inequalities & Wavy Curve Method",
                "Modulus & Absolute Value",
                "Logarithms & Properties",
                "Exponential & Logarithmic Equations"
            ]
        },
        {
            title: "Sets, Relations and Functions",
            classLevels: ["11", "12"],
            term: "SEM_1",
            order: 1,
            topics: [
                "Set Operations & Venn Diagrams",
                "Equivalence Relations",
                "Domain, Range & Graph Transformations",
                "One-One, Onto & Inverse Functions",
                "Functional Equations"
            ]
        },
        {
            title: "Trigonometric Functions and Equations",
            classLevels: ["11"],
            term: "SEM_1",
            order: 2,
            topics: [
                "Compound & Multiple Angle Identities",
                "Trigonometric Equations & General Solutions",
                "Max/Min Values of Trig Expressions",
                "Properties of Triangles"
            ]
        },
        {
            title: "Complex Numbers",
            classLevels: ["11"],
            term: "SEM_1",
            order: 3,
            topics: [
                "Algebra, Conjugate & Modulus-Argument",
                "Argand Plane & Locus Problems",
                "De Moivre's Theorem",
                "Cube & nth Roots of Unity",
                "Rotation Theorem"
            ]
        },
        {
            title: "Quadratic Equations",
            classLevels: ["11"],
            term: "SEM_1",
            order: 4,
            topics: [
                "Nature & Relation of Roots",
                "Common Roots",
                "Graph & Range of Quadratic Expressions",
                "Location of Roots",
                "Theory of Higher Degree Equations"
            ]
        },
        {
            title: "Sequences and Series",
            classLevels: ["11"],
            term: "SEM_1",
            order: 5,
            topics: [
                "Arithmetic Progression (AP)",
                "Geometric Progression (GP) & AGP",
                "Harmonic Progression (HP)",
                "AM-GM-HM Inequalities",
                "Method of Differences & Telescoping Sums"
            ]
        },
        {
            title: "Permutations and Combinations",
            classLevels: ["11"],
            term: "SEM_2",
            order: 6,
            topics: [
                "Fundamental Principle of Counting",
                "Permutations with/without Repetition",
                "Circular Permutations & Grouping",
                "Beggar's Method (Stars & Bars)",
                "Derangements & Inclusion-Exclusion"
            ]
        },
        {
            title: "Binomial Theorem",
            classLevels: ["11"],
            term: "SEM_2",
            order: 7,
            topics: [
                "General & Middle Term",
                "Numerically Greatest Term",
                "Properties & Sums of Binomial Coefficients",
                "Multinomial Theorem",
                "Remainder & Divisibility Problems"
            ]
        },
        {
            title: "Straight Lines",
            classLevels: ["11"],
            term: "SEM_2",
            order: 8,
            topics: [
                "Forms of Line Equations",
                "Distance, Foot of Perpendicular & Image",
                "Angle Bisectors",
                "Family of Lines & Concurrency",
                "Pair of Straight Lines"
            ]
        },
        {
            title: "Circles",
            classLevels: ["11"],
            term: "SEM_2",
            order: 9,
            topics: [
                "Standard & Parametric Equations",
                "Tangents, Normals & Director Circle",
                "Chord of Contact & Pair of Tangents",
                "Orthogonality & Radical Axis",
                "Family of Circles"
            ]
        },
        {
            title: "Conic Sections (Parabola, Ellipse & Hyperbola)",
            classLevels: ["11"],
            term: "SEM_2",
            order: 10,
            topics: [
                "Parabola Standard Forms & Focal Chords",
                "Tangents & Normals to Parabola",
                "Ellipse & Auxiliary Circle",
                "Hyperbola & Asymptotes",
                "Rectangular Hyperbola"
            ]
        },
        {
            title: "Limits, Continuity and Differentiability",
            classLevels: ["11", "12"],
            term: "SEM_3",
            order: 11,
            topics: [
                "Standard Limits & Indeterminate Forms",
                "L'Hopital's Rule & Series Expansions",
                "Sandwich Theorem",
                "Continuity & Types of Discontinuity",
                "Differentiability & Chain/Implicit Differentiation"
            ]
        },
        {
            title: "Statistics",
            classLevels: ["11"],
            term: "SEM_2",
            order: 12,
            topics: [
                "Mean, Median & Mode",
                "Mean Deviation",
                "Variance & Standard Deviation",
                "Combined Mean & Variance"
            ]
        },
        // Class 12
        {
            title: "Inverse Trigonometric Functions",
            classLevels: ["12"],
            term: "SEM_3",
            order: 13,
            topics: [
                "Principal Value Branches",
                "Domain, Range & Graphs of ITF",
                "Conversion & Sum-Difference Identities",
                "ITF Equations & Simplifications"
            ]
        },
        {
            title: "Matrices and Determinants",
            classLevels: ["12"],
            term: "SEM_3",
            order: 14,
            topics: [
                "Matrix Algebra & Special Matrices",
                "Properties of Determinants",
                "Adjoint & Inverse of a Matrix",
                "System of Linear Equations (Cramer & Matrix)",
                "Cayley-Hamilton Theorem"
            ]
        },
        {
            title: "Applications of Derivatives (AOD)",
            classLevels: ["12"],
            term: "SEM_3",
            order: 15,
            topics: [
                "Tangents, Normals & Rate of Change",
                "Monotonicity (Increasing/Decreasing)",
                "Local & Global Maxima-Minima",
                "Rolle's & Lagrange Mean Value Theorems",
                "Curve Sketching & Inequalities"
            ]
        },
        {
            title: "Indefinite Integration",
            classLevels: ["12"],
            term: "SEM_3",
            order: 16,
            topics: [
                "Substitution Method",
                "Integration by Parts",
                "Partial Fractions",
                "Trigonometric & Irrational Integrals"
            ]
        },
        {
            title: "Definite Integration",
            classLevels: ["12"],
            term: "SEM_4",
            order: 17,
            topics: [
                "King's & Queen's Properties",
                "Periodic & Even/Odd Integrals",
                "Leibniz Rule (Newton-Leibniz)",
                "Limit of a Sum",
                "Estimation & Reduction Formulas"
            ]
        },
        {
            title: "Area Under Curves",
            classLevels: ["12"],
            term: "SEM_4",
            order: 18,
            topics: [
                "Area Bounded by Single Curve",
                "Area Between Two Curves",
                "Symmetry & Shifting Tricks"
            ]
        },
        {
            title: "Differential Equations",
            classLevels: ["12"],
            term: "SEM_4",
            order: 19,
            topics: [
                "Order & Degree",
                "Variable Separable & Homogeneous DE",
                "Linear Differential Equations & Integrating Factor",
                "Bernoulli & Exact Differentials",
                "Orthogonal Trajectories"
            ]
        },
        {
            title: "Vector Algebra",
            classLevels: ["12"],
            term: "SEM_4",
            order: 20,
            topics: [
                "Section Formula & Collinearity",
                "Dot Product & Projections",
                "Cross Product & Area",
                "Scalar & Vector Triple Products",
                "Vector Equations"
            ]
        },
        {
            title: "Three Dimensional (3D) Geometry",
            classLevels: ["12"],
            term: "SEM_4",
            order: 21,
            topics: [
                "Direction Cosines & Ratios",
                "Equations of Line in Space",
                "Skew Lines & Shortest Distance",
                "Equations of Plane & Family of Planes",
                "Image & Foot of Perpendicular in 3D"
            ]
        },
        {
            title: "Probability",
            classLevels: ["12"],
            term: "SEM_4",
            order: 22,
            topics: [
                "Classical & Geometric Probability",
                "Conditional Probability & Independent Events",
                "Total Probability & Bayes' Theorem",
                "Random Variables & Expectation",
                "Binomial Distribution"
            ]
        }
    ],

    BIO: [
        // Class 11
        {
            title: "Diversity in Living World",
            classLevels: ["11"],
            term: "SEM_1",
            order: 1,
            topics: [
                "Biological Classification (Five Kingdoms)",
                "Plant Kingdom (Algae to Angiosperms)",
                "Animal Kingdom (Phyla & Chordata)",
                "Taxonomy & Nomenclature"
            ]
        },
        {
            title: "Structural Organisation in Plants and Animals",
            classLevels: ["11"],
            term: "SEM_1",
            order: 2,
            topics: [
                "Morphology of Flowering Plants",
                "Anatomy of Flowering Plants",
                "Animal Tissues & Frog/Cockroach"
            ]
        },
        {
            title: "Cell: Structure, Biomolecules and Division",
            classLevels: ["11"],
            term: "SEM_1",
            order: 3,
            topics: [
                "Prokaryotic & Eukaryotic Cells",
                "Cell Organelles",
                "Biomolecules & Enzymes",
                "Mitosis & Meiosis (Cell Cycle)"
            ]
        },
        {
            title: "Plant Physiology",
            classLevels: ["11"],
            term: "SEM_2",
            order: 4,
            topics: [
                "Photosynthesis (C3, C4 & CAM)",
                "Cellular Respiration (Glycolysis, Krebs, ETS)",
                "Plant Growth Regulators (Auxin, Gibberellin, etc.)"
            ]
        },
        {
            title: "Human Physiology",
            classLevels: ["11"],
            term: "SEM_2",
            order: 5,
            topics: [
                "Breathing & Exchange of Gases",
                "Body Fluids & Circulation",
                "Excretory Products & Osmoregulation",
                "Locomotion & Movement",
                "Neural & Endocrine Control"
            ]
        },
        // Class 12
        {
            title: "Reproduction in Plants and Humans",
            classLevels: ["12"],
            term: "SEM_3",
            order: 6,
            topics: [
                "Sexual Reproduction in Flowering Plants",
                "Human Gametogenesis & Menstrual Cycle",
                "Fertilisation & Embryonic Development",
                "Reproductive Health"
            ]
        },
        {
            title: "Genetics and Evolution",
            classLevels: ["12"],
            term: "SEM_3",
            order: 7,
            topics: [
                "Mendelian Inheritance & Pedigree Analysis",
                "Linkage & Chromosomal Disorders",
                "DNA Replication, Transcription & Translation",
                "Lac Operon & Human Genome",
                "Origin & Mechanisms of Evolution"
            ]
        },
        {
            title: "Biology and Human Welfare",
            classLevels: ["12"],
            term: "SEM_3",
            order: 8,
            topics: [
                "Human Diseases & Immunity",
                "AIDS & Cancer",
                "Microbes in Household, Industry & Sewage"
            ]
        },
        {
            title: "Biotechnology and Its Applications",
            classLevels: ["12"],
            term: "SEM_4",
            order: 9,
            topics: [
                "Restriction Enzymes & Vectors",
                "PCR & Gel Electrophoresis",
                "Bt Crops & Gene Therapy",
                "Transgenic Animals & Biopiracy"
            ]
        },
        {
            title: "Ecology and Environment",
            classLevels: ["12"],
            term: "SEM_4",
            order: 10,
            topics: [
                "Organisms & Population Interactions",
                "Ecosystem Productivity & Pyramids",
                "Biodiversity Hotspots & Conservation"
            ]
        }
    ],

    GK: [
        {
            title: "Indian History and Culture",
            classLevels: [],
            term: null,
            order: 1,
            topics: [
                "Ancient India",
                "Indian Freedom Movement",
                "Art and Heritage"
            ]
        },
        {
            title: "Indian Polity and Geography",
            classLevels: [],
            term: null,
            order: 2,
            topics: [
                "Constitution of India",
                "Rivers and Mountain Systems",
                "States and Capitals"
            ]
        },
        {
            title: "Science and Technology Trivia",
            classLevels: [],
            term: null,
            order: 3,
            topics: [
                "ISRO and Space Missions",
                "Everyday Science",
                "Inventions and Discoveries"
            ]
        }
    ]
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
                    isActive: true
                }
            },
            { upsert: true, new: true, setDefaultsOnInsert: true }
        );
        subjectMap.set(subject.code, subject);
    }

    let chapterCount = 0;

    for (const [subjectCode, chapters] of Object.entries(
        CHAPTER_SEEDS_BY_SUBJECT_CODE
    )) {
        const subject = subjectMap.get(subjectCode);
        if (!subject) continue;

        for (const ch of chapters) {
            const chapterSlug = slugify(ch.title);
            const topics = (ch.topics || []).map(title => ({
                title,
                slug: slugify(title)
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
                        aliases: ch.aliases || [],
                        topics,
                        isActive: true
                    }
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
        subjectMap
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
