// kit: the tiny test runner every test file shares.
//   node tests/<file>.test.js "<words>" runs only the tests whose names contain those words
let passed = 0;
let failed = 0;
const only = process.argv[2] || "";

// Runs one named test and records whether it passed
function test(name, body) {
  if (only && name.indexOf(only) === -1) return;
  try {
    body();
    passed += 1;
    console.log("PASS  " + name);
  } catch (problem) {
    failed += 1;
    console.log("FAIL  " + name + ": " + (problem && problem.message ? problem.message : problem));
  }
}

// Fails a test with a message unless the condition holds
function check(condition, message) {
  if (!condition) throw new Error(message || "check failed");
}

// True if two numbers are equal, allowing for rounding
function near(a, b) {
  return Math.abs(a - b) < 1e-6;
}

// Prints the score; any failure makes the run end with an error code
function finish() {
  console.log("\n" + passed + " passed, " + failed + " failed");
  if (failed > 0) process.exitCode = 1;
}

module.exports = { test, check, near, finish };
