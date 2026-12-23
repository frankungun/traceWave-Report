(function () {
  var root = document.documentElement;
  function setShots() {
    var th = root.getAttribute("data-theme");
    document.querySelectorAll("img[data-shot]").forEach(function (i) { i.src = "/assets/img/shots/" + i.getAttribute("data-shot") + "-" + th + ".png"; });
  }
  setShots();
  var tt = document.getElementById("theme-toggle");
  if (tt) tt.addEventListener("click", function () {
    var n = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    root.setAttribute("data-theme", n);
    try { localStorage.setItem("tw-site-theme", n); } catch (e) {}
    setShots();
  });
  var mb = document.getElementById("menu-btn"), nav = document.getElementById("nav");
  function closeMenu() { if (mb) { mb.setAttribute("aria-expanded", "false"); mb.setAttribute("aria-label", "Open menu"); } document.body.classList.remove("menu-open"); }
  if (mb) {
    mb.addEventListener("click", function () {
      var o = mb.getAttribute("aria-expanded") !== "true";
      mb.setAttribute("aria-expanded", String(o)); mb.setAttribute("aria-label", o ? "Close menu" : "Open menu");
      document.body.classList.toggle("menu-open", o);
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") { closeMenu(); mb.focus(); } });
    nav.addEventListener("click", function (e) { if (e.target.closest("a")) closeMenu(); });
    window.matchMedia("(min-width: 901px)").addEventListener("change", closeMenu);
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-copy]"); if (!b) return;
    var text = b.closest(".code").querySelector("code").textContent;
    var label = b.querySelector(".copy-t");
    function done(ok) { label.textContent = ok ? "Copied" : "Press Ctrl+C"; b.classList.toggle("ok", ok); setTimeout(function () { label.textContent = "Copy"; b.classList.remove("ok"); }, 1800); }
    function fallback() {
      var ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.className = "sr-copy"; document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand("copy"); } catch (x) {} document.body.removeChild(ta); done(ok);
    }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(function () { done(true); }, fallback); else fallback();
  });
  // demo
  var data = document.getElementById("scen-data");
  if (data) {
    var S = JSON.parse(data.textContent), frame = document.getElementById("demo-frame"), loadBox = document.getElementById("frame-load"), loaded = false, cur = S[0];
    var tabs = [].slice.call(document.querySelectorAll(".scen"));
    function esc(s) { var d = document.createElement("div"); d.textContent = s; return d.innerHTML; }
    function loadFrame() { frame.hidden = false; loadBox.hidden = true; frame.src = "/demo/reports/" + cur.file; loaded = true; }
    function select(id, push) {
      cur = S.filter(function (s) { return s.id === id; })[0] || S[0];
      tabs.forEach(function (t) { var on = t.dataset.id === cur.id; t.setAttribute("aria-selected", on); t.tabIndex = on ? 0 : -1; });
      document.getElementById("demo-panel").setAttribute("aria-labelledby", "tab-" + cur.id);
      document.getElementById("demo-title").textContent = cur.name;
      document.getElementById("demo-desc").textContent = cur.desc;
      var ul = document.getElementById("demo-look"); var chk = ul.querySelector("svg") ? ul.querySelector("svg").outerHTML : "";
      ul.innerHTML = cur.look.map(function (l) { return "<li>" + chk + esc(l) + "</li>"; }).join("");
      var href = "/demo/reports/" + cur.file;
      document.getElementById("demo-open").href = href;
      var dl = document.getElementById("demo-dl"); dl.href = href; dl.setAttribute("download", "traceWave-demo-" + cur.id + ".html");
      if (loaded) frame.src = href;
      if (push) history.replaceState(null, "", "#" + cur.id);
    }
    tabs.forEach(function (t, i) {
      t.addEventListener("click", function () { select(t.dataset.id, true); });
      t.addEventListener("keydown", function (e) {
        var k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!k) return;
        e.preventDefault(); var n = tabs[(i + k + tabs.length) % tabs.length]; n.focus(); select(n.dataset.id, true);
      });
    });
    document.getElementById("frame-go").addEventListener("click", loadFrame);
    select((location.hash || "").slice(1) || S[0].id, false);
  }
})();
