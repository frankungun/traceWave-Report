// Replaces emoji glyphs with inline Lucide-style SVG icons (16px-ish, 1.75 stroke) at runtime.
// Works on static and dynamically rendered text; <option>/placeholder text just drops the emoji.
const P = {
	check: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
	x: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
	warn: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
	dot: '<circle cx="12" cy="12" r="6" fill="currentColor"/>',
	clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
	timer: '<path d="M10 2h4"/><path d="M12 14l3-3"/><circle cx="12" cy="14" r="8"/>',
	hourglass: '<path d="M5 22h14"/><path d="M5 2h14"/><path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22"/><path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"/>',
	refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
	listChecks: '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
	shieldCheck: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
	history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
	network: '<rect x="16" y="16" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/><rect x="9" y="2" width="6" height="6" rx="1"/><path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3"/><path d="M12 12V8"/>',
	fileCode: '<path d="M10 12.5 8 15l2 2.5"/><path d="m14 12.5 2 2.5-2 2.5"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"/>',
	copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
	list: '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
	chart: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
	up: '<path d="M16 7h6v6"/><path d="m22 7-8.5 8.5-5-5L2 17"/>',
	down: '<path d="M16 17h6v-6"/><path d="m22 17-8.5-8.5-5 5L2 7"/>',
	globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
	zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
	flask: '<path d="M14 2v6a2 2 0 0 0 .245.96l5.51 10.08A2 2 0 0 1 18 22H6a2 2 0 0 1-1.755-2.96l5.51-10.08A2 2 0 0 0 10 8V2"/><path d="M6.453 15h11.094"/><path d="M8.5 2h7"/>',
	search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
	alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
	camera: '<path d="M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z"/><circle cx="12" cy="13" r="3"/>',
	video: '<path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
	tag: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>',
	target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
	shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
	shuffle: '<path d="m18 14 4 4-4 4"/><path d="m18 2 4 4-4 4"/><path d="M2 18h1.973a4 4 0 0 0 3.3-1.7l5.454-7.6a4 4 0 0 1 3.3-1.7H22"/><path d="M2 6h1.972a4 4 0 0 1 3.6 2.2"/><path d="M22 18h-6.041a4 4 0 0 1-3.3-1.8l-.359-.45"/>',
	calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
	right: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
	folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
	file: '<path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"/><path d="M14 2v5a1 1 0 0 0 1 1h5"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
	download: '<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>',
	pkg: '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><path d="m3.3 7 8.7 5 8.7-5"/>',
	gauge: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
	trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
	building: '<rect width="16" height="20" x="4" y="2" rx="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01"/>',
	clap: '<path d="M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3Z"/><path d="m6.2 5.3 3.1 3.9"/><path d="m12.4 3.4 3.1 4"/><path d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
	lock: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
	db: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/>',
	bot: '<path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/>',
	book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20"/>',
	pointer: '<path d="M4.037 4.688a.495.495 0 0 1 .651-.651l16 6.5a.5.5 0 0 1-.063.947l-6.124 1.58a2 2 0 0 0-1.438 1.435l-1.579 6.126a.5.5 0 0 1-.947.063z"/>',
	kbd: '<path d="M10 8h.01"/><path d="M12 12h.01"/><path d="M14 8h.01"/><path d="M16 12h.01"/><path d="M18 8h.01"/><path d="M6 8h.01"/><path d="M7 16h10"/><path d="M8 12h.01"/><rect width="20" height="16" x="2" y="4" rx="2"/>',
	skip: '<path d="M21 4v16"/><path d="M6.029 4.285A2 2 0 0 0 3 6v12a2 2 0 0 0 3.029 1.715l9.997-5.998a2 2 0 0 0 .003-3.432z"/>',
	cog: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
	palette: '<path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z"/><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/>',
	bulb: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
	info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
	chevronRight: '<path d="m9 18 6-6-6-6"/>',
	tick: '<path d="M20 6 9 17l-5-5"/>',
	plug: '<path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/>',
};
// emoji -> [icon, tone]
const MAP = {
	"✅": ["check", "pass"], "❌": ["x", "fail"], "⚠": ["warn", "warn"], "🚨": ["alert", "fail"],
	"🔴": ["dot", "fail"], "🟢": ["dot", "pass"], "🟡": ["dot", "warn"], "⚪": ["dot", "muted"], "🔵": ["dot", "accent"],
	"⏱": ["timer"], "⏰": ["clock"], "⏳": ["hourglass"], "🕐": ["clock"], "🔄": ["refresh"],
	"📋": ["listChecks"], "📊": ["chart"], "📈": ["up"], "📉": ["down"], "🌐": ["globe"], "⚡": ["zap"], "🧪": ["flask"],
	"🔍": ["search"], "📸": ["camera"], "🎥": ["video"], "📹": ["video"], "🎬": ["clap"], "🎭": ["clap"],
	"🏷": ["tag"], "🎯": ["target"], "🛡": ["shield"], "🔰": ["shieldCheck", "pass"], "🕘": ["history"], "🕸": ["network"], "📄": ["fileCode"], "📑": ["copy"], "🔀": ["shuffle"], "📅": ["calendar"], "➡": ["right"],
	"📁": ["folder"], "📝": ["file"], "📜": ["file"], "📥": ["download"], "📦": ["pkg"], "🐌": ["gauge"], "🐢": ["gauge"],
	"🏆": ["trophy"], "🏢": ["building"], "🔒": ["lock"], "🗄": ["db"], "🤖": ["bot"], "📚": ["book"], "👆": ["pointer"],
	"⌨": ["kbd"], "ℹ": ["info", "accent"], "▶": ["chevronRight"], "✓": ["tick"], "▲": ["up"], "▼": ["down"], "↑": ["up"], "↓": ["down"], "⏭": ["skip"], "⚙": ["cog"], "🎨": ["palette"], "💡": ["bulb"], "🔌": ["plug"],
};
const emojiIconCss = `.twi{display:inline-flex;align-items:center;vertical-align:-0.18em;width:1.05em;height:1.05em;flex:none;color:currentColor;line-height:1}
.twi svg{width:100%;height:100%;display:block}
.twi.pass{color:var(--c-pass,#15803d)}.twi.fail{color:var(--c-fail,#dc2626)}.twi.warn{color:var(--c-warn,#b45309)}.twi.muted{color:var(--c-muted,#64748b)}.twi.accent{color:var(--c-accent,#2563eb)}`;
const emojiIconScript = `<style>${emojiIconCss}</style><script>(function(){
var P=${JSON.stringify(P)},M=${JSON.stringify(MAP)};
var keys=Object.keys(M).join("|");
var RE=new RegExp("("+keys+")\\uFE0F?","g"),STRIP=new RegExp("("+keys+")\\uFE0F?\\s?","g");
var SKIP={SCRIPT:1,STYLE:1,TEXTAREA:1,TITLE:1,NOSCRIPT:1};
function svg(k){var m=M[k];return '<span class="twi '+(m[1]||"")+'" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'+P[m[0]]+'</svg></span>'}
function fix(root){
 if(!root||!root.nodeType)return;
 var w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,null),n,list=[];
 while((n=w.nextNode())){RE.lastIndex=0;if(RE.test(n.nodeValue))list.push(n)}
 list.forEach(function(t){var p=t.parentNode;if(!p||SKIP[p.nodeName]||p.closest&&p.closest("svg"))return;
  if(p.nodeName==="OPTION"||p.nodeName==="OPTGROUP"){t.nodeValue=t.nodeValue.replace(STRIP,"");return}
  var span=document.createElement("span");span.style.display="contents";
  span.innerHTML=t.nodeValue.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(RE,function(a,k){return svg(k)});
  p.replaceChild(span,t)});
 if(root.querySelectorAll)root.querySelectorAll("[placeholder]").forEach(function(e){var v=e.getAttribute("placeholder");if(RE.test(v)){RE.lastIndex=0;e.setAttribute("placeholder",v.replace(STRIP,""))}RE.lastIndex=0});
}
var busy=false;
function run(){busy=true;fix(document.body);busy=false}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",run);else run();
new MutationObserver(function(ms){if(busy)return;busy=true;ms.forEach(function(m){if(m.type==="characterData"){fix(m.target.parentNode)}else m.addedNodes.forEach(function(a){fix(a.nodeType===3?a.parentNode:a)})});busy=false}).observe(document.documentElement,{childList:true,subtree:true,characterData:true});
})();</script>`;

// Native <option> elements cannot hold SVG, so selects marked with data-tw-icons ({"value": "icon"} or
// {"value": ["icon", "tone"]}) are shown through a small custom listbox that uses the same inline icons as the
// rest of the report. The original <select> stays in the DOM (hidden): id, onchange and .value keep working,
// and code that sets select.value updates the visible label.
const SELECT_ICONS = ["listChecks", "check", "x", "skip", "refresh", "history", "timer", "warn"];
const iconSelectCss = `.tw-sel{position:relative;display:inline-block;font-size:12px;vertical-align:middle}
.tw-sel-btn{display:inline-flex;align-items:center;gap:8px;min-width:150px;padding:8px 12px;border:1px solid var(--c-border,#d1d5db);border-radius:6px;background:var(--c-card,#fff);color:var(--c-text,#1f2937);font:inherit;cursor:pointer;text-align:left}
.tw-sel-btn:hover{border-color:var(--c-muted,#9ca3af)}.tw-sel-btn:focus-visible,.tw-sel.open .tw-sel-btn{outline:2px solid var(--c-accent,#2563eb);outline-offset:1px}
.tw-sel-label{flex:1;white-space:nowrap}.tw-sel-chev{width:14px;height:14px;flex:none;color:var(--c-muted,#64748b);transition:transform .15s}.tw-sel.open .tw-sel-chev{transform:rotate(180deg)}
.tw-sel-list{position:absolute;z-index:60;top:calc(100% + 4px);left:0;min-width:100%;margin:0;padding:4px;list-style:none;background:var(--c-card,#fff);border:1px solid var(--c-border,#d8dee6);border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.25)}
.tw-sel-list[hidden]{display:none}
.tw-sel-item{display:flex;align-items:center;gap:8px;padding:7px 10px;border-radius:6px;cursor:pointer;white-space:nowrap;color:var(--c-text,#1f2937)}
.tw-sel-item:hover,.tw-sel-item.active{background:var(--c-surface,#f1f5f9)}.tw-sel-item[aria-selected="true"]{font-weight:600}
.tw-sel-tick{width:14px;height:14px;margin-left:auto;flex:none;color:var(--c-accent,#2563eb);visibility:hidden}.tw-sel-item[aria-selected="true"] .tw-sel-tick{visibility:visible}`;
const iconSelectScript = `<style>${iconSelectCss}</style><script>(function(){
var P=${JSON.stringify(Object.fromEntries(SELECT_ICONS.map((k) => [k, P[k]])))};
var CHEV='<svg class="tw-sel-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
var TICK='<svg class="tw-sel-tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
function icon(name,tone){var d=P[name];if(!d)return "";return '<span class="twi '+(tone||"")+'" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'+d+'</svg></span>'}
function enhance(sel){
 if(sel.__twSel)return;sel.__twSel=true;
 var map={};try{map=JSON.parse(sel.getAttribute("data-tw-icons")||"{}")}catch(e){}
 var wrap=document.createElement("div");wrap.className="tw-sel";
 var btn=document.createElement("button");btn.type="button";btn.className="tw-sel-btn";btn.setAttribute("aria-haspopup","listbox");btn.setAttribute("aria-expanded","false");
 var list=document.createElement("ul");list.className="tw-sel-list";list.setAttribute("role","listbox");list.hidden=true;
 sel.parentNode.insertBefore(wrap,sel);wrap.appendChild(btn);wrap.appendChild(list);wrap.appendChild(sel);sel.style.display="none";
 function ic(v){var m=map[v];if(!m)return "";return Array.isArray(m)?icon(m[0],m[1]):icon(m)}
 var items=Array.prototype.map.call(sel.options,function(o){
  var li=document.createElement("li");li.className="tw-sel-item";li.setAttribute("role","option");li.setAttribute("data-value",o.value);
  li.innerHTML=ic(o.value)+'<span class="tw-sel-text"></span>'+TICK;li.querySelector(".tw-sel-text").textContent=o.textContent;list.appendChild(li);return li});
 var active=-1;
 function render(){var cur=sel.options[sel.selectedIndex];
  btn.innerHTML=ic(cur?cur.value:"")+'<span class="tw-sel-label"></span>'+CHEV;btn.querySelector(".tw-sel-label").textContent=cur?cur.textContent:"";
  items.forEach(function(li){li.setAttribute("aria-selected",li.getAttribute("data-value")===sel.value?"true":"false")})}
 function mark(i){active=i;items.forEach(function(li,n){li.classList.toggle("active",n===i)});if(items[i])items[i].scrollIntoView({block:"nearest"})}
 function open(){list.hidden=false;wrap.classList.add("open");btn.setAttribute("aria-expanded","true");mark(Math.max(sel.selectedIndex,0))}
 function close(){list.hidden=true;wrap.classList.remove("open");btn.setAttribute("aria-expanded","false")}
 function choose(i){var o=sel.options[i];if(!o)return;close();if(sel.value!==o.value){sel.value=o.value;sel.dispatchEvent(new Event("change",{bubbles:true}))}btn.focus()}
 btn.addEventListener("click",function(){list.hidden?open():close()});
 items.forEach(function(li,i){li.addEventListener("click",function(){choose(i)});li.addEventListener("mouseenter",function(){mark(i)})});
 btn.addEventListener("keydown",function(e){var k=e.key;
  if(k==="ArrowDown"||k==="ArrowUp"){e.preventDefault();if(list.hidden)open();else mark(Math.min(items.length-1,Math.max(0,active+(k==="ArrowDown"?1:-1))))}
  else if((k==="Enter"||k===" ")&&!list.hidden){e.preventDefault();choose(active)}
  else if(k==="Escape"&&!list.hidden){e.preventDefault();close()}});
 document.addEventListener("click",function(e){if(!wrap.contains(e.target))close()});
 var d=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,"value");
 Object.defineProperty(sel,"value",{get:function(){return d.get.call(sel)},set:function(v){d.set.call(sel,v);render()},configurable:true});
 render()}
function run(){document.querySelectorAll("select[data-tw-icons]").forEach(enhance)}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",run);else run();
})();</script>`;

const CHEV = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")";
const testDetailCss = `
tr[id^="testSteps"] details,details[data-search-text] details{background:var(--c-card,#fff) !important;border:1px solid var(--c-border,#d8dee6) !important;border-radius:8px !important;padding:0 !important;margin-bottom:8px !important;}
tr[id^="testSteps"] details>summary,details[data-search-text] details>summary{display:flex !important;align-items:center;justify-content:space-between;gap:8px;padding:12px 14px !important;font-size:13px !important;font-weight:600 !important;color:var(--c-text,#1f2937) !important;list-style:none !important;background:transparent !important;}
tr[id^="testSteps"] details>summary::-webkit-details-marker,details[data-search-text] details>summary::-webkit-details-marker{display:none;}
tr[id^="testSteps"] details>summary::after,details[data-search-text] details>summary::after{content:"";width:16px;height:16px;flex:none;background:var(--c-muted,#64748b);-webkit-mask:${CHEV} center/contain no-repeat;mask:${CHEV} center/contain no-repeat;transition:transform .15s;margin-left:auto;}
tr[id^="testSteps"] details[open]>summary::after,details[data-search-text] details[open]>summary::after{transform:rotate(180deg);}
tr[id^="testSteps"] details>summary span,details[data-search-text] details>summary span{color:inherit !important;-webkit-text-fill-color:currentColor !important;}
tr[id^="testSteps"] details>div,details[data-search-text] details>div{margin:0 !important;padding:12px 14px !important;border-top:1px solid var(--c-border,#d8dee6) !important;}
tr[id^="testSteps"] details div[style*="Courier"],details[data-search-text] details div[style*="Courier"]{color:var(--c-text,#1f2937) !important;font-size:12px !important;}
tr[id^="testSteps"] details>summary .twi.fail,details[data-search-text] details>summary .twi.fail{color:var(--c-fail,#dc2626) !important;}
tr[id^="testSteps"] details>summary .twi.pass,details[data-search-text] details>summary .twi.pass{color:var(--c-pass,#15803d) !important;}
tr[id^="testSteps"]>td>div{background:var(--c-surface,#f1f5f9) !important;}
tr[id^="testSteps"] div[style*="padding: 4px 8px"]{background:var(--c-card,#fff) !important;border:1px solid var(--c-border,#d8dee6) !important;border-radius:8px !important;color:var(--c-text,#1f2937) !important;padding:8px 12px !important;}
`;
module.exports = { emojiIconScript, emojiIconCss, iconSelectScript, testDetailCss };
