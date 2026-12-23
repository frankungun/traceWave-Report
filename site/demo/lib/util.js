const zlib = require("zlib");

// Deterministic PRNG so the same fixtures are produced on every run.
function mulberry32(seed) {
	let a = seed >>> 0;
	return function () {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
function hashString(s) {
	let h = 2166136261;
	for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
	return h >>> 0;
}

// --- tiny PNG encoder (RGBA, no dependencies) -------------------------------------------------
const CRC_TABLE = (() => {
	const t = new Uint32Array(256);
	for (let n = 0; n < 256; n++) {
		let c = n;
		for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
		t[n] = c >>> 0;
	}
	return t;
})();
function crc32(buf) {
	let c = 0xffffffff;
	for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
	return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
	const len = Buffer.alloc(4);
	len.writeUInt32BE(data.length);
	const td = Buffer.concat([Buffer.from(type), data]);
	const crc = Buffer.alloc(4);
	crc.writeUInt32BE(crc32(td));
	return Buffer.concat([len, td, crc]);
}
function encodePng(width, height, rgba) {
	const raw = Buffer.alloc((width * 4 + 1) * height);
	for (let y = 0; y < height; y++) {
		raw[y * (width * 4 + 1)] = 0;
		rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
	}
	const ihdr = Buffer.alloc(13);
	ihdr.writeUInt32BE(width, 0);
	ihdr.writeUInt32BE(height, 4);
	ihdr[8] = 8;
	ihdr[9] = 6;
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk("IHDR", ihdr),
		chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
		chunk("IEND", Buffer.alloc(0)),
	]);
}

// A schematic "failure screenshot" of a fictional storefront: header, product cards and an error banner.
// It is drawn from rectangles only (no text), so nothing real can be captured in it.
function failureScreenshot({ width = 640, height = 360, accent = [220, 38, 38] } = {}) {
	const px = Buffer.alloc(width * height * 4);
	const rect = (x, y, w, h, [r, g, b], a = 255) => {
		for (let yy = y; yy < Math.min(y + h, height); yy++)
			for (let xx = x; xx < Math.min(x + w, width); xx++) {
				const o = (yy * width + xx) * 4;
				px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = a;
			}
	};
	rect(0, 0, width, height, [244, 246, 249]);
	rect(0, 0, width, 44, [255, 255, 255]);
	rect(0, 44, width, 1, [216, 222, 230]);
	rect(18, 14, 26, 16, [37, 99, 235]);
	rect(56, 18, 90, 8, [31, 41, 55]);
	rect(width - 210, 18, 44, 8, [100, 116, 139]);
	rect(width - 150, 18, 44, 8, [100, 116, 139]);
	rect(width - 90, 18, 60, 8, [37, 99, 235]);
	rect(40, 70, width - 80, 54, [254, 226, 226]);
	rect(40, 70, 5, 54, accent);
	rect(62, 86, 24, 24, accent);
	rect(100, 88, 260, 8, [127, 29, 29]);
	rect(100, 104, 190, 6, [153, 27, 27]);
	for (let c = 0; c < 3; c++) {
		const x = 40 + c * ((width - 80) / 3 + 0);
		rect(Math.round(x), 150, Math.round((width - 80) / 3) - 12, 170, [255, 255, 255]);
		rect(Math.round(x) + 12, 162, Math.round((width - 80) / 3) - 36, 80, [226, 232, 240]);
		rect(Math.round(x) + 12, 256, 110, 8, [31, 41, 55]);
		rect(Math.round(x) + 12, 274, 70, 6, [100, 116, 139]);
		rect(Math.round(x) + 12, 292, 54, 16, [37, 99, 235]);
	}
	return encodePng(width, height, px);
}

module.exports = { mulberry32, hashString, encodePng, failureScreenshot };
