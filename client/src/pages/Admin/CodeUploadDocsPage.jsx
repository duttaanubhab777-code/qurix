import { useState } from "react";
import { Link } from "react-router-dom";
import Button from "../../components/ui/Button.jsx";
import { DownloadIcon, SparklesIcon, CheckCircleIcon } from "../../components/ui/Icons.jsx";

const SAMPLE_JSON = `{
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
}`;

const MATCH_TABLE_JSON = `{
  "ref": "Q10",
  "type": "SINGLE_CORRECT",
  "difficulty": "MEDIUM",
  "nature": "CONCEPTUAL",
  "text": "Match each inequality in **Column-I** with **Column-II**:",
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
}`;

const AI_PROMPT = `Extract all questions from the attached PDF/images into a valid Qurix Code Upload JSON file (schema: "qurix.pack.v1").
Rules:
1. Solve EVERY question independently and verify the printed answer key (fix any wrong answers/typos and list what you fixed).
2. Use ONLY valid enums:
   - type: SINGLE_CORRECT | MULTIPLE_CORRECT | INTEGER | NUMERICAL | SHORT_ANSWER
   - difficulty: EASY | MEDIUM | HARD
   - nature: CONCEPTUAL | FORMULA_BASED | NUMERICAL_HEAVY | MEMORY_BASED | MULTI_CONCEPT
3. Set marks { "positive": 4, "negative": 1 } for MCQ & Integer/Numerical; { "positive": 4, "negative": 0 } for Short Answer.
4. For Column Matching questions, NEVER use SVG — use zero-storage "matchTable": { "headers": [...], "rows": [[...], ...] }.
5. Use "diagramSvg" ONLY for real geometry/graph figures.
6. Write clear step-by-step solutions using **Step 1:** formatting and $...$ / $$...$$ LaTeX.
7. Output clean JSON ready to paste into Qurix Admin -> Code Upload (tick "Update existing duplicates" to update already uploaded questions in-place).`;

export default function CodeUploadDocsPage() {
  const [copiedKey, setCopiedKey] = useState("");

  const copyText = async (key, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(""), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handlePrintPdf = () => {
    window.print();
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-10 animate-fade-up print:max-w-none print:space-y-4 print:pb-0">
      {/* Top Action Bar (hidden in PDF print) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-xs print:hidden">
        <Link
          to="/admin"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-extrabold text-slate-700 hover:bg-slate-100 transition-colors"
        >
          ← Back to Question Studio
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="soft"
            icon={copiedKey === "prompt" ? CheckCircleIcon : SparklesIcon}
            onClick={() => copyText("prompt", AI_PROMPT)}
          >
            {copiedKey === "prompt" ? "AI Prompt Copied!" : "Copy AI Prompt"}
          </Button>
          <Button
            size="sm"
            variant="primary"
            icon={DownloadIcon}
            onClick={handlePrintPdf}
          >
            Download PDF (Print)
          </Button>
        </div>
      </div>

      {/* Main Printable Document Sheet */}
      <article className="space-y-6 rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs print:border-0 print:p-0 print:shadow-none">
        {/* Header */}
        <header className="border-b-2 border-[#0B1A4A] pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#0B1A4A] px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-white">
              qurix.pack.v1
            </span>
            <span className="rounded-full bg-indigo-50 px-3 py-0.5 text-[11px] font-bold text-indigo-700">
              AI &amp; Vibe-Coder Reference
            </span>
          </div>
          <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold text-[#0B1A4A]">
            Qurix Smart Code Upload &amp; In-Place Update Guide
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Feed this page (or its printed PDF) directly to Gemini, Claude, ChatGPT, or Cursor along with any question PDF to generate 100% valid <code>.qurix.json</code> packs.
          </p>
        </header>

        {/* Section 1: How Update Existing Duplicates Works */}
        <section className="space-y-3">
          <h2 className="text-lg font-extrabold text-[#0B1A4A]">
            1. How Code Upload &amp; In-Place Question Updating Works
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
              <p className="text-xs font-extrabold uppercase tracking-wide text-blue-700">
                Step A • Parse &amp; Normalize
              </p>
              <p className="text-xs leading-relaxed text-slate-700">
                Strips leading numbers (<code>Q1.</code>, <code>1)</code>) before DB save while keeping <code>ref</code> as a preview badge. Preserves exact A/B/C/D option order (no shuffle) and auto-normalizes <code>nature</code> aliases.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
              <p className="text-xs font-extrabold uppercase tracking-wide text-purple-700">
                Step B • 4-Layer Duplicate Check
              </p>
              <p className="text-xs leading-relaxed text-slate-700">
                Calls <code>POST /api/v1/questions/bulk-check-duplicates</code> to detect <strong>EXACT_DB</strong> (100%), <strong>EXACT_BATCH</strong> (100%), <strong>PYQ_MATCH</strong> (95% — catches image vs text duplicates), and <strong>NEAR_DB</strong> (≥80%).
              </p>
            </div>
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-1.5 sm:col-span-2">
              <p className="text-xs font-extrabold uppercase tracking-wide text-indigo-800">
                Step C • &ldquo;Update Existing Duplicates&rdquo; (In-Place Bulk Update)
              </p>
              <p className="text-xs leading-relaxed text-slate-700">
                By default, existing DB duplicates are skipped. When you tick <strong>Update existing duplicates</strong>, every matched card with a <code>matchedQuestionId</code> switches from <code>POST /api/v1/questions</code> to <strong><code>PATCH /api/v1/questions/:id</code></strong> — updating marks (<code>+4/-1</code>), answers, solutions, and tables <strong>in-place</strong> with zero duplicate records.
              </p>
            </div>
          </div>
        </section>

        {/* Section 2: Strict Backend Enums */}
        <section className="space-y-2.5">
          <h2 className="text-lg font-extrabold text-[#0B1A4A]">
            2. Valid Backend Schema Enums &amp; Answer Formats
          </h2>
          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-[#0B1A4A] text-white">
                  <th className="px-3 py-2.5 font-extrabold">Field</th>
                  <th className="px-3 py-2.5 font-extrabold">Allowed Values / Exact Format</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-700">
                <tr className="bg-white">
                  <td className="px-3 py-2 font-bold text-slate-900">type</td>
                  <td className="px-3 py-2 font-mono text-[11px]">SINGLE_CORRECT, MULTIPLE_CORRECT, INTEGER, NUMERICAL, SHORT_ANSWER, LONG_ANSWER, TRUE_FALSE, ASSERTION_REASON</td>
                </tr>
                <tr className="bg-slate-50/70">
                  <td className="px-3 py-2 font-bold text-slate-900">difficulty</td>
                  <td className="px-3 py-2 font-mono text-[11px]">EASY, MEDIUM, HARD</td>
                </tr>
                <tr className="bg-white">
                  <td className="px-3 py-2 font-bold text-slate-900">nature</td>
                  <td className="px-3 py-2 font-mono text-[11px]">CONCEPTUAL, FORMULA_BASED, NUMERICAL_HEAVY, MEMORY_BASED, MULTI_CONCEPT</td>
                </tr>
                <tr className="bg-slate-50/70">
                  <td className="px-3 py-2 font-bold text-slate-900">language / status</td>
                  <td className="px-3 py-2 font-mono text-[11px]">language: EN | BN &nbsp;•&nbsp; status: APPROVED | DRAFT | PENDING_REVIEW</td>
                </tr>
                <tr className="bg-white">
                  <td className="px-3 py-2 font-bold text-slate-900">MCQ Answer</td>
                  <td className="px-3 py-2 font-mono text-[11px]">{`{ "correctOptions": ["A"] }`} (or multiple keys for MULTIPLE_CORRECT)</td>
                </tr>
                <tr className="bg-slate-50/70">
                  <td className="px-3 py-2 font-bold text-slate-900">Integer / Numerical</td>
                  <td className="px-3 py-2 font-mono text-[11px]">{`{ "numericValue": -3, "tolerance": 0.05 }`} OR {`{ "numericRange": { "min": 4.9, "max": 5.1 } }`}</td>
                </tr>
                <tr className="bg-white">
                  <td className="px-3 py-2 font-bold text-slate-900">Short / Long Answer</td>
                  <td className="px-3 py-2 font-mono text-[11px]">{`{ "textAnswer": "$x \\in (-\\infty, 2)$" }`}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Section 3: Zero-Storage Column Matching Tables */}
        <section className="space-y-2.5">
          <h2 className="text-lg font-extrabold text-[#0B1A4A]">
            3. Zero-Storage Column Matching Tables (No SVG / No Cloudinary!)
          </h2>
          <p className="text-xs leading-relaxed text-slate-700">
            For Match-the-Column questions, use the built-in <code>matchTable</code> field (or a Markdown pipe table in <code>text</code>). <code>MathText.jsx</code> renders a responsive Navy-header HTML table with live KaTeX math in every cell and safely ignores modulus pipes like <code>$|x - 1|$</code> — using <strong>0 KB</strong> of Cloudinary storage. Use <code>diagramSvg</code> only for real geometric figures or plotted graphs.
          </p>
          <pre className="overflow-x-auto rounded-2xl bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-emerald-300 print:whitespace-pre-wrap print:bg-slate-100 print:text-slate-900 print:border print:border-slate-300">
            {MATCH_TABLE_JSON}
          </pre>
        </section>

        {/* Section 4: Sample Pack JSON */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold text-[#0B1A4A]">
              4. Complete <code>.qurix.json</code> Pack Example
            </h2>
            <button
              type="button"
              onClick={() => copyText("sample", SAMPLE_JSON)}
              className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-200 print:hidden"
            >
              {copiedKey === "sample" ? "Copied ✓" : "Copy JSON"}
            </button>
          </div>
          <pre className="overflow-x-auto rounded-2xl bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-sky-300 print:whitespace-pre-wrap print:bg-slate-100 print:text-slate-900 print:border print:border-slate-300">
            {SAMPLE_JSON}
          </pre>
        </section>

        {/* Section 5: Copy-Paste AI Prompt */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold text-[#0B1A4A]">
              5. Ready-to-Use AI Prompt (For Vibe-Coders)
            </h2>
            <button
              type="button"
              onClick={() => copyText("prompt2", AI_PROMPT)}
              className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700 hover:bg-indigo-100 print:hidden"
            >
              {copiedKey === "prompt2" ? "Copied ✓" : "Copy Prompt"}
            </button>
          </div>
          <pre className="overflow-x-auto whitespace-pre-wrap rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 font-mono text-[11px] leading-relaxed text-slate-800">
            {AI_PROMPT}
          </pre>
        </section>
      </article>
    </div>
  );
}
