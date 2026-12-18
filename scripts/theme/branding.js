// Single source for branding assets. Everything comes from report-config.json (edited via Config Manager).
const DEFAULT_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="15" fill="#2f5be6"/><path d="M12 33h7l6-14 9 26 6-17 4 5h8" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="33" r="3.2" fill="#fff"/><circle cx="52" cy="29" r="3.2" fill="#fff"/></svg>`;
const DEFAULT_FAVICON = "data:image/svg+xml," + encodeURIComponent(DEFAULT_ICON_SVG);

function faviconLink(config) {
	const href = config?.branding?.logoUrl || DEFAULT_FAVICON;
	const lower = String(href).toLowerCase();
	let type = "image/svg+xml";
	if (lower.startsWith("data:image/")) type = lower.split(";")[0].replace("data:", "").split(",")[0] || type;
	else if (lower.endsWith(".png")) type = "image/png";
	else if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) type = "image/jpeg";
	else if (lower.endsWith(".webp")) type = "image/webp";
	else if (lower.endsWith(".gif")) type = "image/gif";
	else if (lower.endsWith(".ico")) type = "image/x-icon";
	return `<link rel="icon" type="${type}" href="${href}">`;
}
module.exports = { DEFAULT_ICON_SVG, DEFAULT_FAVICON, faviconLink };
