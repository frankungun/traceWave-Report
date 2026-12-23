// Single definition of the API failure metrics, shared by the current-run stats,
// the history (trend/history cards) and the insights so that every view agrees.
//
//   A log is one ATTEMPT of a test. A test that is retried has several logs with the same testName;
//   only its last attempt (latest timestamp) is the final verdict.
//   executedTests          distinct tests (testName), i.e. attempts minus the retried ones
//   failedAssertions       one entry per test whose FINAL attempt failed (failed/timedOut/interrupted).
//                          A log without a verdict falls back to "has failed HTTP calls".
//   failedAttempts         failing attempts that were followed by another attempt of the same test
//                          (whether the retry passed or failed again)
//   failedHttpRequests     all failed HTTP calls
//   expectedErrorResponses failed HTTP calls inside tests that passed (e.g. an asserted 409/401)
//   unexpectedHttpErrors   failedHttpRequests - expectedErrorResponses
//   testsWithHttpErrors    logs that contain at least one failed HTTP call

const FAILED_TEST_STATUSES = new Set(["failed", "timedOut", "interrupted"]);

// A failed HTTP call is "expected" when the test it belongs to still passed: the test asked for
// that response (an asserted 404/409/401, a pending/draft page that must not be public yet, a
// route it aborted itself). Logs without a testStatus (older history) cannot be classified and
// stay "unexpected" so they are never silently hidden.
function isExpectedHttpFailure(log) {
	return Boolean(log && log.testStatus && !FAILED_TEST_STATUSES.has(log.testStatus));
}

function classifyApiLogs(logs) {
	const list = Array.isArray(logs) ? logs : [];
	// Index of each test's final attempt: latest timestamp, later position on ties/missing timestamps.
	const time = (log) => Date.parse(log?.timestamp) || 0;
	const keyOf = (log, i) => log.testName ?? `#${i}`;
	const finalAttempt = new Map();
	list.forEach((log, i) => {
		if (!log) return;
		const key = keyOf(log, i);
		const prev = finalAttempt.get(key);
		if (prev === undefined || time(log) >= time(list[prev])) finalAttempt.set(key, i);
	});
	const result = {
		executedTests: finalAttempt.size,
		failedAssertions: [],
		failedAttempts: 0,
		failedHttpRequests: 0,
		expectedErrorResponses: 0,
		unexpectedHttpErrors: 0,
		testsWithHttpErrors: 0,
	};

	list.forEach((log, i) => {
		if (!log) return;
		const failedHttp = (log.failedApis || []).length;
		const verdictFailed = log.testStatus ? FAILED_TEST_STATUSES.has(log.testStatus) : failedHttp > 0;
		result.failedHttpRequests += failedHttp;
		if (failedHttp > 0) result.testsWithHttpErrors += 1;
		if (log.testStatus && !verdictFailed) result.expectedErrorResponses += failedHttp;

		// A failed attempt that was retried is a failed attempt, not a failed assertion - whether the retry
		// passed (flaky) or failed again (then the retry is the one failed assertion for that test).
		const isFinal = finalAttempt.get(keyOf(log, i)) === i;
		if (verdictFailed && !isFinal) result.failedAttempts += 1;
		if (verdictFailed && isFinal) {
			result.failedAssertions.push({
				testName: log.testName,
				failedCount: failedHttp,
				failedApis: log.failedApis || [],
				testStatus: log.testStatus,
				testError: log.testError,
			});
		}
	});

	result.unexpectedHttpErrors = result.failedHttpRequests - result.expectedErrorResponses;
	return result;
}

module.exports = { classifyApiLogs, isExpectedHttpFailure, FAILED_TEST_STATUSES };
