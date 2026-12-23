// NovaShop: a FICTIONAL e-commerce application used only for the traceWave public demo.
// Every name, URL (api.novashop.example is a reserved example domain) and value in here is synthetic.
// Each test lists the HTTP calls its (synthetic) run records: [method, path, typical duration in ms].

const BASE_URL = "https://staging.novashop.example";
const API_BASE = "https://api.novashop.example/v1";

// slug = tests/<slug>/ folder (traceWave derives the module from it)
const MODULES = [
	{
		slug: "authentication",
		title: "Authentication",
		tag: "@authentication",
		tests: [
			["customer can log in with valid credentials", [["POST", "/auth/login", 240], ["GET", "/account/me", 120]], { smoke: true }],
			["login is rejected with a wrong password", [["POST", "/auth/login", 210, 401]], { expectedError: true }],
			["customer can log out and the session is cleared", [["POST", "/auth/logout", 90]], {}],
			["password reset email is requested", [["POST", "/auth/password-reset", 260]], {}],
			["session expires after inactivity", [["GET", "/account/me", 110, 401]], { expectedError: true }],
			["new customer can register", [["POST", "/auth/register", 330], ["POST", "/auth/login", 220]], { smoke: true }],
		],
	},
	{
		slug: "user-accounts",
		title: "User Accounts",
		tag: "@user-accounts",
		tests: [
			["customer updates their profile name", [["GET", "/account/me", 120], ["PATCH", "/account/me", 190]], {}],
			["customer adds a delivery address", [["POST", "/account/addresses", 230], ["GET", "/account/addresses", 140]], {}],
			["customer removes a saved address", [["DELETE", "/account/addresses/a-1001", 160]], {}],
			["customer changes notification preferences", [["PUT", "/account/preferences", 175]], {}],
			["customer downloads their data export", [["POST", "/account/export", 420], ["GET", "/account/export/e-77", 260]], {}],
		],
	},
	{
		slug: "product-catalog",
		title: "Product Catalog",
		tag: "@product-catalog",
		tests: [
			["category page lists products with prices", [["GET", "/products?category=shoes", 260, 200, "catalog"]], { smoke: true }],
			["product page shows gallery and description", [["GET", "/products/p-2041", 190, 200, "catalog"], ["GET", "/products/p-2041/reviews", 210]], { smoke: true }],
			["out of stock products disable the add button", [["GET", "/products/p-9001", 180, 200, "catalog"]], {}],
			["product filters narrow the result list", [["GET", "/products?category=shoes&size=42", 280, 200, "catalog"]], {}],
			["sorting by price reorders the grid", [["GET", "/products?sort=price_asc", 270, 200, "catalog"]], {}],
			["unknown product shows the not found page", [["GET", "/products/p-0000", 95, 404]], { expectedError: true }],
		],
	},
	{
		slug: "search",
		title: "Search",
		tag: "@search",
		tests: [
			["search returns relevant products", [["GET", "/search?q=running+shoes", 310, 200, "search"]], { smoke: true }],
			["search suggestions appear while typing", [["GET", "/search/suggest?q=run", 150, 200, "search"], ["GET", "/search/suggest?q=runn", 150, 200, "search"]], {}],
			["empty search shows helpful guidance", [["GET", "/search?q=zzzzqq", 240, 200, "search"]], {}],
			["search keeps filters after sorting", [["GET", "/search?q=jacket&sort=rating", 330, 200, "search"]], {}],
			["recent searches are saved for the customer", [["GET", "/search/recent", 100]], {}],
		],
	},
	{
		slug: "shopping-cart",
		title: "Shopping Cart",
		tag: "@shopping-cart",
		tests: [
			["customer adds a product to the cart", [["POST", "/cart/items", 200], ["GET", "/cart", 130]], { smoke: true }],
			["changing quantity updates the cart total", [["PATCH", "/cart/items/i-1", 180], ["GET", "/cart", 125]], {}],
			["removing an item empties the cart line", [["DELETE", "/cart/items/i-1", 150]], {}],
			["cart survives a page reload", [["GET", "/cart", 120]], {}],
			["guest cart merges after login", [["POST", "/auth/login", 220], ["POST", "/cart/merge", 260]], {}],
			["unavailable item is flagged in the cart", [["GET", "/cart", 130]], {}],
		],
	},
	{
		slug: "checkout",
		title: "Checkout",
		tag: "@checkout",
		tests: [
			["customer completes checkout with a saved card", [["POST", "/checkout/start", 220, 200, "checkout"], ["POST", "/payments/authorize", 640, 200, "payments"], ["POST", "/checkout/confirm", 380, 200, "checkout"]], { smoke: true, key: "checkout-saved-card" }],
			["applying a discount code updates the order total", [["POST", "/checkout/discount", 230, 200, "checkout"], ["GET", "/checkout/summary", 160, 200, "checkout"]], { key: "discount-code" }],
			["shipping method changes the delivery estimate", [["PUT", "/checkout/shipping", 210, 200, "checkout"]], {}],
			["checkout validates a missing postal code", [["POST", "/checkout/start", 190, 422]], { expectedError: true }],
			["guest checkout creates an account on request", [["POST", "/checkout/start", 230, 200, "checkout"], ["POST", "/auth/register", 320]], {}],
			["order summary lists every cart line", [["GET", "/checkout/summary", 150, 200, "checkout"]], {}],
		],
	},
	{
		slug: "payments",
		title: "Payments",
		tag: "@payments",
		tests: [
			["card payment is authorized", [["POST", "/payments/authorize", 610, 200, "payments"]], { smoke: true }],
			["declined card shows a clear message", [["POST", "/payments/authorize", 580, 402]], { expectedError: true }],
			["3-D Secure challenge completes", [["POST", "/payments/authorize", 620, 200, "payments"], ["POST", "/payments/3ds/complete", 450, 200, "payments"]], {}],
			["wallet payment redirects and returns", [["POST", "/payments/wallet/start", 340, 200, "payments"]], {}],
			["refund is requested for a paid order", [["POST", "/payments/refunds", 400]], {}],
		],
	},
	{
		slug: "order-management",
		title: "Order Management",
		tag: "@order-management",
		tests: [
			["order history lists the newest order first", [["GET", "/orders?limit=10", 220]], { key: "order-history-sort" }],
			["order detail shows items and totals", [["GET", "/orders/o-5001", 190]], {}],
			["customer cancels an unshipped order", [["POST", "/orders/o-5002/cancel", 260]], {}],
			["tracking link opens the carrier page", [["GET", "/orders/o-5001/tracking", 170]], {}],
			["customer cannot open another customer's order", [["GET", "/orders/o-9999", 120, 403]], { expectedError: true }],
			["invoice can be downloaded as PDF", [["GET", "/orders/o-5001/invoice", 380]], {}],
		],
	},
	{
		slug: "administration",
		title: "Administration",
		tag: "@administration",
		tests: [
			["admin can create a product", [["POST", "/admin/products", 310], ["GET", "/admin/products/p-3001", 170]], {}],
			["admin can unpublish a product", [["POST", "/admin/products/p-3001/unpublish", 230]], {}],
			["admin sees the daily sales dashboard", [["GET", "/admin/reports/sales?range=1d", 520]], {}],
			["support agent searches customers by email", [["GET", "/admin/customers?email=demo", 260]], {}],
			["non-admin cannot reach the admin area", [["GET", "/admin/products", 90, 403]], { expectedError: true }],
		],
	},
	{
		slug: "api-integrations",
		title: "API Integrations",
		tag: "@api-integrations",
		tests: [
			["inventory sync updates product stock", [["POST", "/integrations/inventory/sync", 480], ["GET", "/products/p-2041", 190]], {}],
			["shipping rates are fetched from the carrier", [["GET", "/integrations/shipping/rates", 560]], {}],
			["tax service returns a rate for the destination", [["GET", "/integrations/tax/rate?zip=10001", 300]], {}],
			["webhook signature is verified", [["POST", "/integrations/webhooks/test", 140]], {}],
			["rate limiting returns a retry hint", [["GET", "/integrations/limits/probe", 80, 429]], { expectedError: true }],
		],
	},
];

module.exports = { BASE_URL, API_BASE, MODULES };
