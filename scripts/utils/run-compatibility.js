// Execution Compatibility Check: decides whether two runs can be compared on duration.
// Comparing total or average duration is only meaningful when both runs executed (nearly)
// the same tests in the same browsers/projects. Only data stored in the run history can be
// checked: test identity (name), browser/project (the first part of a test's suite) and
// the test count. Project, environment, tag filter and execution config are not stored.

const MIN_OVERLAP = 0.9;

function browserOf(test) {
	const suite = String(test?.suite || "");
	const idx = suite.indexOf(" > ");
	return idx > 0 ? suite.slice(0, idx) : "";
}

/**
 * @param {Array<{name:string,duration?:number,suite?:string}>} currentTests
 * @param {Array<{name:string,duration?:number,suite?:string}>|undefined} previousTests
 * @returns {{verified:boolean, compatible:boolean, reasons:string[], overlap:number,
 *   currentCount:number, previousCount:number, shared:number,
 *   likeForLike:null|{tests:number,currentMs:number,previousMs:number,changePct:number}}}
 */
function checkRunCompatibility(currentTests, previousTests) {
	if (!Array.isArray(currentTests) || !Array.isArray(previousTests) || previousTests.length === 0 || currentTests.length === 0) {
		// Old history entries have no per-test data, so scope cannot be verified.
		return { verified: false, compatible: true, reasons: [], overlap: 1, currentCount: currentTests?.length || 0, previousCount: previousTests?.length || 0, shared: 0, likeForLike: null };
	}

	const prevByName = new Map(previousTests.map((t) => [t.name, t]));
	const sharedPairs = currentTests.filter((t) => prevByName.has(t.name)).map((t) => [t, prevByName.get(t.name)]);
	const union = new Set([...currentTests.map((t) => t.name), ...previousTests.map((t) => t.name)]).size;
	const overlap = union > 0 ? sharedPairs.length / union : 1;

	const reasons = [];
	if (currentTests.length !== previousTests.length) {
		reasons.push(`test count changed (${previousTests.length} \u2192 ${currentTests.length})`);
	}
	if (overlap < MIN_OVERLAP) {
		reasons.push(`only ${sharedPairs.length} test(s) are in both runs (${Math.round(overlap * 100)}% overlap)`);
	}
	const browsers = (list) => [...new Set(list.map(browserOf).filter(Boolean))].sort().join(",");
	if (browsers(currentTests) !== browsers(previousTests)) {
		reasons.push(`browser/project set changed (${browsers(previousTests) || "n/a"} \u2192 ${browsers(currentTests) || "n/a"})`);
	}

	const compatible = overlap >= MIN_OVERLAP && browsers(currentTests) === browsers(previousTests);
	let likeForLike = null;
	if (!compatible && sharedPairs.length > 0) {
		const currentMs = sharedPairs.reduce((a, [c]) => a + (c.duration || 0), 0);
		const previousMs = sharedPairs.reduce((a, [, p]) => a + (p.duration || 0), 0);
		if (previousMs > 0) likeForLike = { tests: sharedPairs.length, currentMs, previousMs, changePct: ((currentMs - previousMs) / previousMs) * 100 };
	}
	return { verified: true, compatible, reasons, overlap, currentCount: currentTests.length, previousCount: previousTests.length, shared: sharedPairs.length, likeForLike };
}

module.exports = { checkRunCompatibility };
