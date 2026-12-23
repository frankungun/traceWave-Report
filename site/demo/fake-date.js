// Preloaded with `node -r`: `new Date()` returns FAKE_NOW (epoch ms) so every report/history timestamp is deterministic.
const RealDate = Date;
const fixed = Number(process.env.FAKE_NOW);
if (Number.isFinite(fixed)) {
	class FakeDate extends RealDate {
		constructor(...args) {
			if (args.length === 0) super(fixed);
			else super(...args);
		}
		// Date.now() stays real: generate-unified-report.js uses it for a wait loop that would never end if frozen.
	}
	global.Date = FakeDate;
}
