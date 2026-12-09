import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createSuggestionBudget,
  searchWithQuotaRecovery,
  waitForSearchQuota,
} from "./search-requests.ts";

test("remote suggestions are spaced out and cached without delaying explicit searches", () => {
  const budget = createSuggestionBudget();
  assert.equal(budget.delay(0), 1600);
  budget.started(1600);
  assert.equal(budget.delay(2500), 4100);
  assert.equal(budget.delay(6000), 1600);
  budget.store("https://own.test|amixem", ["amixem"], 6000);
  assert.deepEqual(budget.read("https://own.test|amixem", 7000), ["amixem"]);
  assert.equal(budget.read("https://other.test|amixem", 7000), undefined);
  assert.equal(budget.read("https://own.test|amixem", 306_000), undefined);
});

test("suggestion memory is bounded and empty results expire sooner", () => {
  const budget = createSuggestionBudget();
  for (let index = 0; index < 33; index++)
    budget.store(String(index), ["value"], 0);
  assert.equal(budget.read("0", 1), undefined);
  assert.deepEqual(budget.read("32", 1), ["value"]);
  budget.store("empty", [], 0);
  assert.deepEqual(budget.read("empty", 1), []);
  assert.equal(budget.read("empty", 30_000), undefined);
});

const quota = () => new Error("Upstream rate limit reached for this process");

test("a process quota preserves the search and retries exactly once after waiting", async () => {
  let attempts = 0;
  const waiting: boolean[] = [];
  const result = await searchWithQuotaRecovery(
    async () => {
      if (++attempts === 1) throw quota();
      return ["Amixem"];
    },
    {
      signal: new AbortController().signal,
      onWaiting: (value) => waiting.push(value),
      isVisible: () => true,
      wait: async () => {
        assert.equal(attempts, 1);
      },
    },
  );
  assert.deepEqual(result, ["Amixem"]);
  assert.equal(attempts, 2);
  assert.deepEqual(waiting, [true, false]);
});

test("an exhausted recovery surfaces the quota without an automatic retry loop", async () => {
  let attempts = 0;
  await assert.rejects(
    searchWithQuotaRecovery(
      async () => {
        attempts++;
        throw quota();
      },
      {
        signal: new AbortController().signal,
        onWaiting: () => {},
        isVisible: () => true,
        wait: async () => {},
      },
    ),
    /Upstream rate limit/,
  );
  assert.equal(attempts, 2);
});

test("real upstream failures are surfaced immediately", async () => {
  let waits = 0;
  await assert.rejects(
    searchWithQuotaRecovery(
      async () => {
        throw new Error("Daily quota exceeded by external source");
      },
      {
        signal: new AbortController().signal,
        onWaiting: () => {},
        isVisible: () => true,
        wait: async () => {
          waits++;
        },
      },
    ),
    /Daily quota/,
  );
  assert.equal(waits, 0);
});

test("a replaced query cancels the cooldown, and hidden searches do not retry", async () => {
  const controller = new AbortController();
  const waiting = waitForSearchQuota(controller.signal);
  controller.abort();
  await assert.rejects(waiting, /Search cancelled/);
  let attempts = 0;
  await assert.rejects(
    searchWithQuotaRecovery(
      async () => {
        attempts++;
        throw quota();
      },
      {
        signal: new AbortController().signal,
        onWaiting: () => {},
        isVisible: () => false,
        wait: async () => {},
      },
    ),
    /Upstream rate limit/,
  );
  assert.equal(attempts, 1);
});
