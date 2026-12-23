// Returns a <script> tag with Chart.js inlined, so generated reports work offline.
// The bundled file is Chart.js 4.4.0 (scripts/vendor/chart.umd.min.js).
// Falls back to the CDN tag only if the bundled file cannot be read.
const fs = require("fs");
const path = require("path");

const CDN_URL = "https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js";
let cached;

function getChartJsScriptTag() {
	if (cached) return cached;
	try {
		const source = fs.readFileSync(path.join(__dirname, "..", "vendor", "chart.umd.min.js"), "utf8");
		// A literal "</script" inside inline JS would end the tag early.
		cached = `<script>${source.replace(/<\/script/gi, "<\\/script")}</script>`;
	} catch (e) {
		console.warn(`Chart.js bundle not found, falling back to CDN: ${e.message}`);
		cached = `<script src="${CDN_URL}"></script>`;
	}
	return cached;
}

module.exports = { getChartJsScriptTag };
