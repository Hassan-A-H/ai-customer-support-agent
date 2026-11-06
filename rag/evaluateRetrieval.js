import { retrieveRelevantPolicies } from "./retrieve.js";

// Test cases used to evaluate the quality of our RAG retrieval.
// "expected" is the policy we expect the retriever to find.
const testCases = [
  {
    query: "How many days do I have to return a product?",
    expected: "return_policy",
  },
  {
    query: "My product arrived damaged. Do I have to pay for return shipping?",
    expected: "return_policy",
  },
  {
    query: "How long does it take to get my money back?",
    expected: "refund_policy",
  },
  {
    query: "How long does shipping usually take?",
    expected: "shipping_policy",
  },
  {
    query: "Can I cancel my order while it is being processed?",
    expected: "cancellation_policy",
  },
  {
    // This query is intentionally unrelated to our policies.
    // We expect the retriever to return no relevant documents.
    query: "What is the weather like today?",
    expected: null,
  },
];

const resultsByQuery = [];

for (const testCase of testCases) {
  const results = await retrieveRelevantPolicies(testCase.query);

  const topResult = results[0];
  resultsByQuery.push({
    query: testCase.query,
    expected: testCase.expected,
    retrieved: results.map((result) => ({ policyId: result.policyId, score: result.score })),
    top1Correct: testCase.expected === null ? null : topResult?.policyId === testCase.expected,
    recallAt2: testCase.expected === null ? null : results.some((result) => result.policyId === testCase.expected),
    correctlyAbstained: testCase.expected === null ? results.length === 0 : null,
  });
}

const relevant = resultsByQuery.filter((result) => result.expected !== null);
const unrelated = resultsByQuery.filter((result) => result.expected === null);
const summary = {
  cases: resultsByQuery.length,
  top1Accuracy: `${relevant.filter((result) => result.top1Correct).length}/${relevant.length}`,
  recallAt2: `${relevant.filter((result) => result.recallAt2).length}/${relevant.length}`,
  abstentionAccuracy: `${unrelated.filter((result) => result.correctlyAbstained).length}/${unrelated.length}`,
  results: resultsByQuery,
};

console.log(JSON.stringify(summary, null, 2));
