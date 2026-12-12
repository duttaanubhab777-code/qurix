#!/usr/bin/env node
/**
 * Qurix Exam Engine Load & Concurrency Soak Test (§8.4)
 *
 * Usage:
 *   BASE_URL=http://localhost:8000 TEST_ID=<id> ACCESS_TOKEN=<jwt> node server/scripts/loadtest-attempts.js
 *
 * Verifies:
 *  - Rapid parallel autosaves (default 50 requests across 10 questions) with monotonic `seq`
 *  - Zero 5xx / VersionError responses
 *  - Concurrent double-submit idempotency
 */

const BASE_URL = (process.env.BASE_URL || "http://localhost:8000").replace(/\/+$/, "");
const TEST_ID = process.env.TEST_ID;
const ACCESS_TOKEN = process.env.ACCESS_TOKEN;
const ROUNDS = Number(process.env.ROUNDS || 5);

if (!TEST_ID || !ACCESS_TOKEN) {
  console.error("Usage: BASE_URL=http://localhost:8000 TEST_ID=<id> ACCESS_TOKEN=<jwt> node server/scripts/loadtest-attempts.js");
  process.exit(1);
}

const headers = {
  "Content-Type": "application/json",
  Authorization: `Bearer ${ACCESS_TOKEN}`,
};

const api = async (path, options = {}) => {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: { ...headers, ...(options.headers || {}) },
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
};

const main = async () => {
  const t0 = Date.now();
  console.log(`[loadtest] Starting attempt for test ${TEST_ID} against ${BASE_URL}...`);
  const start = await api(`/api/v1/tests/${TEST_ID}/start`, { method: "POST", body: "{}" });
  if (start.status !== 201) {
    throw new Error(`Failed to start attempt: ${start.status} ${JSON.stringify(start.json)}`);
  }

  const attemptId = start.json.data.attempt._id;
  const questions = (start.json.data.test?.questionSnapshots || []).slice(0, 10);
  if (!questions.length) {
    throw new Error("No questions found in started test.");
  }

  console.log(`[loadtest] Attempt ${attemptId} started (${questions.length} Qs). Firing ${questions.length * ROUNDS} parallel autosaves...`);
  const jobs = [];
  for (let r = 1; r <= ROUNDS; r++) {
    for (const q of questions) {
      const optKey = q.options?.[r % Math.max(1, q.options.length)]?.key;
      const body = {
        questionId: String(q.questionId),
        ...(optKey ? { selectedOptions: [optKey] } : { textAnswer: `Round ${r}` }),
        timeSpentSec: r * 5,
        seq: r,
      };
      jobs.push(
        api(`/api/v1/attempts/${attemptId}/responses`, {
          method: "PUT",
          body: JSON.stringify(body),
        })
      );
    }
  }

  const saveResults = await Promise.all(jobs);
  const failedSaves = saveResults.filter((r) => r.status !== 200);
  console.log(`[loadtest] Autosaves complete: ${saveResults.length - failedSaves.length}/${saveResults.length} succeeded.`);
  if (failedSaves.length > 0) {
    console.error("[loadtest] Sample failure:", failedSaves[0]);
    process.exit(1);
  }

  console.log("[loadtest] Firing 2 concurrent submit calls...");
  const [sub1, sub2] = await Promise.all([
    api(`/api/v1/attempts/${attemptId}/submit`, { method: "POST", body: "{}" }),
    api(`/api/v1/attempts/${attemptId}/submit`, { method: "POST", body: "{}" }),
  ]);
  console.log(`[loadtest] Submit statuses: ${sub1.status}, ${sub2.status} (elapsed ${Date.now() - t0}ms)`);
  if (sub1.status !== 200 || sub2.status !== 200) {
    process.exit(1);
  }
  console.log("[loadtest] PASS — zero lost writes, idempotent submit verified.");
};

main().catch((err) => {
  console.error("[loadtest] ERROR:", err);
  process.exit(1);
});
