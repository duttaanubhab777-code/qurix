# Qurix Smart Code Upload & In-Place Update Guide (`qurix.pack.v1`)

> **For Vibe-Coders & AI Assistants (Gemini, Claude, ChatGPT, Cursor, Copilot):**
> Feed this document directly to any AI along with a question PDF/image and ask it to output a valid `.qurix.json` file. Everything below matches the exact live backend Zod schema (`server/src/validators/question.validator.js`, `server/src/validators/passage.validator.js`) and frontend parser (`client/src/pages/Admin/codeImportSpec.js`).

---

## 1. How Code Upload & In-Place Question Updating Works

When you paste or upload a `.qurix.json` pack in **Admin → Code Upload**:

1. **Client-Side Parse & Auto-Normalization (`codeImportSpec.js`):**
   - Strips leading question numbers (`Q1.`, `1)`, `# DIBY-01`) from `text` so database questions stay clean for randomized tests, while keeping `ref` as a preview-only badge.
   - Preserves options in exact `A, B, C, D` order (never shuffled).
   - Auto-normalizes `nature` aliases (e.g., `APPLICATION` → `CONCEPTUAL`).
   - Converts structured `matchTable` objects into **zero-storage native Markdown tables** rendered live with KaTeX inside `MathText.jsx`.
   - Parses **`passages[]`** (with optional `diagramSvg` / `diagramBase64` / `diagramUrl` and `matchTable`) and links questions via `passageRef` + `passageOrder` (or flattened from nested `passages[].questions[]`).
2. **4-Layer Smart Duplicate Check (`POST /api/v1/questions/bulk-check-duplicates`):**
   - `EXACT_DB` (100%): Normalized LaTeX/text hash matches an existing question in MongoDB. Returns `matchedQuestionId`.
   - `EXACT_BATCH` (100%): Duplicate inside the same JSON file.
   - `PYQ_MATCH` (95%): Same PYQ exam+year and identical options signature (catches image-only vs text-only duplicates!). Returns `matchedQuestionId`.
   - `NEAR_DB` / `NEAR_BATCH` (≥ 80%): High token similarity against existing DB/file items.
3. **In-Place Question Update (`Update existing duplicates` toggle):**
   - By default, `EXACT_DB` and `PYQ_MATCH` cards are auto-deselected so duplicates are never accidentally created.
   - When you check **"Update existing duplicates"** in Code Upload:
     - Every duplicate card that has a `matchedQuestionId` is automatically selected.
     - On clicking **Upload**, instead of calling `POST /api/v1/questions`, the uploader calls **`PATCH /api/v1/questions/:matchedQuestionId`** with the updated payload!
     - **Result:** Marks (`+4/-1`), PYQ tags, answers, numerical values, solutions, `matchTable` tables, tags, and syllabus metadata are updated **in-place** in MongoDB with **zero duplicate records**.
4. **Auto-Syllabus & Auto-Passage Creation (`autoCreateSyllabus: true`):**
   - Missing Subjects, Chapters, and Chapter Topics are automatically created in MongoDB during upload and instantly refreshed across Question Studio popups.
   - Passages referenced by selected questions are automatically created once (`POST /api/v1/passages`) and their generated `passageId` is attached to every linked question in order (`passageOrder: 1, 2, 3...`).

---

## 2. Exact `.qurix.json` (`qurix.pack.v1`) Schema

```json
{
  "schema": "qurix.pack.v1",
  "title": "Basic Mathematics — Practice Pack",
  "autoCreateSyllabus": true,
  "defaults": {
    "exam": "JEE_MAIN",
    "subject": "Mathematics",
    "chapter": "Basic Mathematics and Logarithm",
    "language": "EN",
    "status": "APPROVED",
    "marks": { "positive": 4, "negative": 1 }
  },
  "questions": [
    {
      "ref": "Q1",
      "type": "SINGLE_CORRECT",
      "topic": "Logarithms",
      "difficulty": "MEDIUM",
      "nature": "CONCEPTUAL",
      "pyq": {
        "exam": "JEE_MAIN",
        "year": 2025,
        "shift": "24 Jan Shift 2",
        "reference": "Paper 1 Q12"
      },
      "text": "The value of $\\log_2 8 + \\log_3 9$ is:",
      "options": [
        { "key": "A", "text": "$4$" },
        { "key": "B", "text": "$5$" },
        { "key": "C", "text": "$6$" },
        { "key": "D", "text": "$7$" }
      ],
      "answer": { "correctOptions": ["B"] },
      "solution": {
        "text": "**Step 1:** $\\log_2 8 = 3$ and $\\log_3 9 = 2$.\n\n**Step 2:** $3 + 2 = 5$. Option **(B)**.",
        "hint": "Rewrite 8 as $2^3$ and 9 as $3^2$."
      },
      "tags": ["Logarithms", "PYQ"]
    }
  ]
}
```

### Valid Backend Enum Values (STRICT)
| Field | Allowed Values |
| :--- | :--- |
| `type` | `SINGLE_CORRECT`, `MULTIPLE_CORRECT`, `INTEGER`, `NUMERICAL`, `SHORT_ANSWER`, `LONG_ANSWER`, `TRUE_FALSE`, `ASSERTION_REASON`, `MATRIX_MATCH` |
| `difficulty` | `EASY`, `MEDIUM`, `HARD` |
| `nature` | `CONCEPTUAL`, `FORMULA_BASED`, `NUMERICAL_HEAVY`, `MEMORY_BASED`, `MULTI_CONCEPT` |
| `language` | `EN`, `BN` |
| `status` | `APPROVED`, `DRAFT`, `PENDING_REVIEW` |
| `pyq.exam` | `JEE_MAIN`, `JEE_ADV`, `WBJEE`, `NEET_UG`, `WBCHSE_11`, `WBCHSE_12`, `CBSE_12` (or any custom exam code) |

### Answer Formats by Question Type
- **MCQ (`SINGLE_CORRECT` / `MULTIPLE_CORRECT` / `ASSERTION_REASON` / `MATRIX_MATCH`):** `"answer": { "correctOptions": ["A"] }` (or `["A", "C", "D"]`). Shorthand `"correct": ["A"]` is also accepted.
- **Integer / Numerical (`INTEGER` / `NUMERICAL`):**
  - Exact value: `"answer": { "numericValue": -3, "tolerance": 0.05, "unit": "m/s" }`
  - Range: `"answer": { "numericRange": { "min": 4.9, "max": 5.1 } }`
- **Subjective / Interval (`SHORT_ANSWER` / `LONG_ANSWER`):** `"answer": { "textAnswer": "$x \\in (-\\infty, 2)$" }`.

### PYQ Metadata Formats
Both nested (`pyq` / `source`) and flat fields are supported:
- **Nested (Recommended):** `"pyq": { "exam": "JEE_MAIN", "year": 2024, "shift": "27 Jan Shift 1", "reference": "Paper 1" }`
- **Flat Shorthand:** `"isPyq": true, "examCode": "WBJEE", "year": 2023, "shift": "Paper 1", "reference": "Q14"`

---

## 3. Passages / Comprehension + Linked Questions

You can upload comprehension passages together with all their linked questions in **two ways** (both are fully supported and auto-linked in MongoDB):

### Method A: Nested `questions[]` inside each `passages[]` item (Easiest for AI)
Questions inside `passages[].questions[]` automatically inherit `subject`, `chapter`, `topic`, `exam`, `language`, `difficulty`, and `pyq` from their parent passage unless overridden, and receive automatic `passageOrder` (`1, 2, 3...`).

```json
{
  "schema": "qurix.pack.v1",
  "title": "EMI Comprehension Pack — JEE Advanced",
  "autoCreateSyllabus": true,
  "defaults": {
    "exam": "JEE_ADV",
    "subject": "Physics",
    "chapter": "Electromagnetic Induction",
    "language": "EN",
    "status": "APPROVED",
    "marks": { "positive": 3, "negative": 1 }
  },
  "passages": [
    {
      "ref": "P1",
      "title": "Conducting Rod Sliding on Rails",
      "difficulty": "HARD",
      "text": "A conducting rod of mass $m$ and length $L$ slides without friction on two parallel horizontal rails connected by a resistor $R$ in a uniform vertical magnetic field $B$.",
      "diagramSvg": "<svg viewBox=\"0 0 300 120\" width=\"300\" height=\"120\">...</svg>",
      "tags": ["paragraph", "emi"],
      "pyq": { "exam": "JEE_ADV", "year": 2022, "shift": "Paper 1" },
      "questions": [
        {
          "ref": "Q1",
          "type": "SINGLE_CORRECT",
          "text": "If the rod is given an initial velocity $v_0$, the total heat dissipated in $R$ is:",
          "options": [
            { "key": "A", "text": "$\\frac{1}{2}mv_0^2$" },
            { "key": "B", "text": "$mv_0^2$" },
            { "key": "C", "text": "$\\frac{1}{4}mv_0^2$" },
            { "key": "D", "text": "$2mv_0^2$" }
          ],
          "answer": { "correctOptions": ["A"] },
          "solution": {
            "text": "**Step 1:** By energy conservation, all initial kinetic energy converts into Joule heat in $R$.\n\n**Step 2:** $H = \\frac{1}{2}mv_0^2$. Option **(A)**."
          }
        },
        {
          "ref": "Q2",
          "type": "INTEGER",
          "text": "If $m = 2\\text{ kg}$ and $v_0 = 2\\text{ m/s}$, find the total heat dissipated (in Joules).",
          "answer": { "numericValue": 4 },
          "solution": { "text": "$H = \\frac{1}{2} \\times 2 \\times 2^2 = 4\\text{ J}$." }
        }
      ]
    }
  ]
}
```

### Method B: Top-Level `passages[]` + `passageRef` on `questions[]`
Use this when mixing standalone questions and passage questions in the same pack:

```json
{
  "schema": "qurix.pack.v1",
  "defaults": { "exam": "JEE_MAIN", "subject": "Mathematics", "chapter": "Logarithms" },
  "passages": [
    {
      "ref": "P1",
      "title": "Logarithmic Domain Paragraph",
      "text": "Consider $f(x) = \\log_2(x^2 - 5x + 6)$ on its natural domain $D$."
    }
  ],
  "questions": [
    {
      "ref": "Q1",
      "passageRef": "P1",
      "passageOrder": 1,
      "type": "SINGLE_CORRECT",
      "text": "The domain $D$ of $f(x)$ is:",
      "options": [
        { "key": "A", "text": "$(-\\infty, 2) \\cup (3, \\infty)$" },
        { "key": "B", "text": "$(2, 3)$" }
      ],
      "answer": { "correctOptions": ["A"] }
    }
  ]
}
```

> **Linking to an already-existing passage in MongoDB:** Pass `"passageId": "<24-char ObjectId>"` and `"passageOrder": 1` directly on a question object.

---

## 4. Zero-Storage Column Matching Tables (No SVG / No Cloudinary Needed!)

Instead of generating SVG/PNG images for Match-the-Column questions (which wastes Cloudinary storage), use the built-in **`matchTable`** field (works on both questions and passages):

```json
{
  "ref": "Q10",
  "type": "SINGLE_CORRECT",
  "text": "Match each item in **Column-I** with **Column-II**:",
  "matchTable": {
    "headers": ["Column - I", "Column - II"],
    "rows": [
      ["**(A)** $\\frac{x - 1}{x + 2} > 0$", "**(P)** $x \\in (-\\infty, -2) \\cup (1, \\infty)$"],
      ["**(B)** $|x - 2| \\le 3$", "**(Q)** $x \\in [-1, 5]$"]
    ]
  },
  "options": [
    { "key": "A", "text": "$A \\to P,\\; B \\to Q$" },
    { "key": "B", "text": "$A \\to Q,\\; B \\to P$" }
  ],
  "answer": { "correctOptions": ["A"] }
}
```
- `MathText.jsx` renders this as a responsive Navy-header HTML table with live KaTeX math in every cell and safely ignores modulus pipes like `$|x - 1|$` inside cells.
- You can also write a standard Markdown pipe table (`| Col 1 | Col 2 |`) directly inside any question, passage, or solution text!
- **Real Diagrams / Geometry / Graphs:** Only use `"diagramSvg": "<svg ...>...</svg>"`, `"diagramBase64"`, or `"diagramUrl"` for actual geometric figures or plotted curves.

---

## 5. Copy-Paste AI Prompt for Vibe-Coders

```text
Extract all questions (including any comprehension passages and their linked questions) from the attached PDF/images into a valid Qurix Code Upload JSON file (schema: "qurix.pack.v1").
Rules:
1. Solve EVERY question independently and verify the printed answer key (fix any wrong answers/typos and note them).
2. Use ONLY valid enums:
   - type: SINGLE_CORRECT | MULTIPLE_CORRECT | INTEGER | NUMERICAL | SHORT_ANSWER | LONG_ANSWER | TRUE_FALSE | ASSERTION_REASON | MATRIX_MATCH
   - difficulty: EASY | MEDIUM | HARD
   - nature: CONCEPTUAL | FORMULA_BASED | NUMERICAL_HEAVY | MEMORY_BASED | MULTI_CONCEPT
3. Include PYQ metadata whenever an exam/year is printed: "pyq": { "exam": "JEE_MAIN", "year": 2024, "shift": "27 Jan Shift 1", "reference": "" }.
4. For Passage / Comprehension / Paragraph questions, put them in "passages": [{ "ref": "P1", "title": "...", "text": "...", "questions": [...] }] (or link top-level questions via "passageRef": "P1", "passageOrder": 1).
5. Set marks { "positive": 4, "negative": 1 } for JEE MCQ & Integer/Numerical questions, and { "positive": 4, "negative": 0 } for Short Answer.
6. For Column Matching questions, NEVER use SVG — use the zero-storage "matchTable": { "headers": [...], "rows": [[...], ...] } field.
7. For actual geometry/graph figures, embed a clean self-contained SVG string in "diagramSvg" (supported on both passages and questions).
8. Write clear step-by-step solutions using **Step 1:** formatting and $...$ / $$...$$ LaTeX.
9. Output clean JSON ready to paste into Qurix Admin -> Code Upload (tick "Update existing duplicates" if updating previously uploaded questions).
```
