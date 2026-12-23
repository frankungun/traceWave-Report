// Single definition of the API failure metrics, shared by the current-run stats,
// the history (trend/history cards) and the insights so that every view agrees.
//
//   failedAssertions       logs whose final Playwright verdict failed (failed/timedOut/interrupted).
//                          A log without a verdict falls back to "has failed HTTP calls".
//   failedAttempts         failing logs of a test that also passed in another log (failed first attempt)
//   failedHttpRequests     all failed HTTP calls
//   expectedErrorResponses failed HTTP calls inside tests that passed (e.g. an asserted 409/401)
//   unexpectedHttpErrors   failedHttpRequests - expectedErrorResponses
//   testsWithHttpErrors    logs that contain at least one failed HTTP call

const FAILED_TEST_STATUSES = new Set(["failed", "timedOut", "interrupted"]);

function classifyApiLogs(logs) {
	const list = Array.isArray(logs) ? logs : [];
	const passedTestNames = new Set(list.filter((l) => l?.testStatus === "passed").map((l) => l.testName));
	const result = {
		failedAssertions: [],
		failedAttempts: 0,
		failedHttpRequests: 0,
		expectedErrorResponses: 0,
		unexpectedHttpErrors: 0,
		testsWithHttpErrors: 0,
	};

	list.forEach((log) => {
		if (!log) return;
		const failedHttp = (log.failedApis || []).length;
		const verdictFailed = log.testStatus ? FAILED_TEST_STATUSES.has(log.testStatus) : failedHttp > 0;
		result.failedHttpRequests += failedHttp;
		if (failedHttp > 0) result.testsWithHttpErrors += 1;
		if (log.testStatus && !verdictFailed) result.expectedErrorResponses += failedHttp;

		// A failed first attempt of a test that passed on retry is a failed attempt, not a failed assertion.
		const passedOnRetry = verdictFailed && Boolean(log.testStatus) && passedTestNames.has(log.testName);
		if (passedOnRetry) result.failedAttempts += 1;
		if (verdictFailed && !passedOnRetry) {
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

module.exports = { classifyApiLogs, FAILED_TEST_STATUSES };
