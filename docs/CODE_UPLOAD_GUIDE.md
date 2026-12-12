# Qurix Smart Code Upload & In-Place Update Guide (`qurix.pack.v1`)

> **For Vibe-Coders & AI Assistants (Gemini, Claude, ChatGPT, Cursor, Copilot):**
> Feed this document directly to any AI along with a question PDF/image and ask it to output a valid `.qurix.json` file. Everything below matches the exact live backend Zod schema (`server/src/validators/question.validator.js`) and frontend parser (`client/src/pages/Admin/codeImportSpec.js`).

---

## 1. How Code Upload & In-Place Question Updating Works

When you paste or upload a `.qurix.json` pack in **Admin → Code Upload**:

1. **Client-Side Parse & Auto-Normalization (`codeImportSpec.js`):**
   - Strips leading question numbers (`Q1.`, `1)`, `# DIBY-01`) from `text` so database questions stay clean for randomized tests, while keeping `ref` as a preview-only badge.
   - Preserves options in exact `A, B, C, D` order (never shuffled).
   - Auto-normalizes `nature` aliases (e.g., `APPLICATION` → `CONCEPTUAL`).
   - Converts structured `matchTable` objects into **zero-storage native Markdown tables** rendered live with KaTeX inside `MathText.jsx`.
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
     - **Result:** Marks (`+4/-1`), answers, numerical values, solutions, `matchTable` tables, tags, and syllabus metadata are updated **in-place** in MongoDB with **zero duplicate records**.
   - **Tip for fixing mistakes in bulk:** Never delete & re-upload 50 questions manually. Just edit the `.qurix.json` (or ask your AI to fix it), paste it back into **Code Upload**, tick **"Update existing duplicates"**, and click Upload!
4. **Auto-Syllabus Creation (`autoCreateSyllabus: true`):**
   - Missing Subjects, Chapters, and Chapter Topics are automatically created in MongoDB during upload and instantly refreshed across Question Studio popups.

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
      "pyq": { "exam": "JEE_MAIN", "year": 2025, "shift": "24 Jan Shift 2" },
      "text": "The value of $\\log_2 8 + \\log_3 9$ is:",
      "options": [
        { "key": "A", "text": "$4$" },
        { "key": "B", "text": "$5$" },
        { "key": "C", "text": "$6$" },
        { "key": "D", "text": "$7$" }
      ],
      "answer": { "correctOptions": ["B"] },
      "solution": {
        "text": "**Step 1:** $\\log_2 8 = 3$ and $\\log_3 9 = 2$.\n\n**Step 2:** $3 + 2 = 5$. Option **(B)**."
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

### Answer Formats by Question Type
- **MCQ (`SINGLE_CORRECT` / `MULTIPLE_CORRECT`):** `"answer": { "correctOptions": ["A"] }` (or `["A", "C", "D"]`).
- **Integer / Numerical (`INTEGER` / `NUMERICAL`):**
  - Exact value: `"answer": { "numericValue": -3, "tolerance": 0.05, "unit": "m/s" }`
  - Range: `"answer": { "numericRange": { "min": 4.9, "max": 5.1 } }`
  - For negative answers, include `"numericConfig": { "allowNegative": true, "allowDecimal": false, "decimalPlaces": 0 }`.
- **Subjective / Interval (`SHORT_ANSWER` / `LONG_ANSWER`):** `"answer": { "textAnswer": "$x \\in (-\\infty, 2)$" }`.

---

## 3. Zero-Storage Column Matching Tables (No SVG / No Cloudinary Needed!)

Instead of generating SVG/PNG images for Match-the-Column questions (which wastes Cloudinary storage), use the built-in **`matchTable`** field:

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
- You can also write a standard Markdown pipe table (`| Col 1 | Col 2 |`) directly inside any question or solution text!
- **Real Diagrams / Geometry / Graphs:** Only use `"diagramSvg": "<svg ...>...</svg>"`, `"diagramBase64"`, or `"diagramUrl"` for actual geometric figures or plotted curves.

---

## 4. Copy-Paste AI Prompt for Vibe-Coders

```text
Extract all questions from the attached PDF/images into a valid Qurix Code Upload JSON file (schema: "qurix.pack.v1").
Rules:
1. Solve EVERY question independently and verify the printed answer key (fix any wrong answers/typos and note them).
2. Use ONLY valid enums:
   - type: SINGLE_CORRECT | MULTIPLE_CORRECT | INTEGER | NUMERICAL | SHORT_ANSWER
   - difficulty: EASY | MEDIUM | HARD
   - nature: CONCEPTUAL | FORMULA_BASED | NUMERICAL_HEAVY | MEMORY_BASED | MULTI_CONCEPT
3. Set marks { "positive": 4, "negative": 1 } for JEE MCQ & Integer/Numerical questions, and { "positive": 4, "negative": 0 } for Short Answer.
4. For Column Matching questions, NEVER use SVG — use the zero-storage "matchTable": { "headers": [...], "rows": [[...], ...] } field.
5. For actual geometry/graph figures, embed a clean self-contained SVG string in "diagramSvg".
6. Write clear, easy-to-follow step-by-step solutions using **Step 1:** formatting and $...$ / $$...$$ LaTeX.
7. Output clean JSON ready to paste into Qurix Admin -> Code Upload (tick "Update existing duplicates" if updating previously uploaded questions).
```
