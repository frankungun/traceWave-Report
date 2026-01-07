#!/usr/bin/env node

/**
 * Emoji Normalization Utility
 * Ensures all emojis are properly encoded in UTF-8 format
 * Prevents corrupted emoji characters in generated reports
 */

/**
 * Comprehensive map of corrupted emoji patterns to correct UTF-8 emojis
 * This handles common encoding issues that occur when emojis are not properly
 * encoded as UTF-8 or when they're read/written with wrong encoding
 */
const EMOJI_FIX_MAP = {
	// Welcome/Greeting
	'ðŸ"‹': "👋",

	// Charts and Analytics
	'ðŸ"Š': "📊",
	'ðŸ"ˆ': "📈",
	'ðŸ"': "📉",

	// Tools and Settings
	'ðŸ"§': "🔧",
	"âš™": "⚙️",
	"âš™ï¸": "⚙️",
	'âš"': "⚡",

	// Documents and Clipboard
	'ðŸ"‹': "📋",
	'ðŸ"': "📋",

	// Actions
	'ðŸ"„': "🔄",
	"ðŸ'/": "💻",

	// Calendar and Time
	'ðŸ"': "📅",
	"⏱️": "⏱️",
	"⏳": "⏳",

	// Media
	'ðŸ"': "📸",
	ðŸŽ: "🎬",

	// Network/Globe
	'ðŸ"': "🌐",
	ðŸŒ: "🌐",

	// Creative
	ðŸŽ: "🎨",
	ðŸŽ: "🎯",
	ðŸŽ: "💡",

	// Status indicators
	'ðŸ"': "🚀",
	'ðŸ"': "✅",
	'ðŸ"': "❌",
	'ðŸ"': "⚠️",
	"ðŸš€": "🚀",
	'âœ"': "✅",
	'âŒ"': "❌",
	'âš"': "⚠️",
	"ōŸš€": "🚀",
	"💡¯": "💡",

	// Calendar variations
	'ðŸ"…': "📅",

	// Other common patterns
	"â€¢": "•",
	"➡️": "➡️",
	"🚨": "🚨",
	"📥": "📥",
	"💾": "💾",
	"🔍": "🔍",
	"⏭️": "⏭️",
	"✓": "✓",
};

/**
 * Normalize emojis in a string by replacing corrupted patterns with correct UTF-8 emojis
 * @param {string} text - Text that may contain corrupted emojis
 * @returns {string} Text with all emojis normalized to proper UTF-8
 */
function normalizeEmojis(text) {
	if (!text || typeof text !== "string") {
		return text;
	}

	let normalized = text;

	// Apply all fixes from the map
	for (const [corrupted, correct] of Object.entries(EMOJI_FIX_MAP)) {
		// Escape special regex characters in the corrupted pattern
		const escapedPattern = corrupted.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		const regex = new RegExp(escapedPattern, "g");
		normalized = normalized.replace(regex, correct);
	}

	// Additional regex-based fixes for patterns that need special handling
	// Fix "Welcome" text specifically
	normalized = normalized.replace(/ðŸ"‹ Welcome/g, "👋 Welcome");

	return normalized;
}

/**
 * Normalize emojis in an HTML string
 * This ensures proper UTF-8 encoding for all emojis before writing to file
 * @param {string} html - HTML content that may contain corrupted emojis
 * @returns {string} HTML with normalized emojis
 */
function normalizeHtmlEmojis(html) {
	if (!html || typeof html !== "string") {
		return html;
	}

	// Normalize the entire HTML string
	return normalizeEmojis(html);
}

/**
 * Ensure UTF-8 encoding is properly set in HTML meta tag
 * @param {string} html - HTML content
 * @returns {string} HTML with guaranteed UTF-8 charset declaration
 */
function ensureUtf8Encoding(html) {
	if (!html || typeof html !== "string") {
		return html;
	}

	// Check if charset is already declared
	const hasCharset = /<meta\s+charset=["']?UTF-8["']?/i.test(html);

	if (!hasCharset) {
		// Add charset meta tag right after <head>
		html = html.replace(/<head>/i, '<head>\n    <meta charset="UTF-8">');
	} else {
		// Ensure it's properly formatted
		html = html.replace(/<meta\s+charset=["']?[^"']+["']?/i, '<meta charset="UTF-8"');
	}

	return html;
}

/**
 * Process HTML content: normalize emojis and ensure UTF-8 encoding
 * This is the main function to use before writing HTML files
 * @param {string} html - HTML content
 * @returns {string} Processed HTML ready for writing
 */
function processHtmlForReport(html) {
	if (!html || typeof html !== "string") {
		return html;
	}

	// Step 1: Normalize all emojis
	let processed = normalizeHtmlEmojis(html);

	// Step 2: Ensure UTF-8 encoding is declared
	processed = ensureUtf8Encoding(processed);

	return processed;
}

module.exports = {
	normalizeEmojis,
	normalizeHtmlEmojis,
	ensureUtf8Encoding,
	processHtmlForReport,
	EMOJI_FIX_MAP,
};
