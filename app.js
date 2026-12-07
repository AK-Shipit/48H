(function () {
  "use strict";

  var TZ = "Europe/Stockholm";
  var STEPS = ["brief", "text", "design", "live"];
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  // ---------- helpers ----------
  function pad(n) { return String(n).padStart(2, "0"); }

  function hms(ms) {
    if (ms < 0) ms = 0;
    var s = Math.floor(ms / 1000);
    return pad(Math.floor(s / 3600)) + ":" + pad(Math.floor((s % 3600) / 60)) + ":" + pad(s % 60);
  }

  function dhm(ms) {
    if (ms < 0) ms = 0;
    var m = Math.floor(ms / 60000);
    var d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), min = m % 60;
    return (d ? d + " d " : "") + h + " h " + pad(min) + " min";
  }

  function fmtDate(date) {
    return new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(date);
  }
  function fmtTime(date) {
    return new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(date);
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  // Stockholm wall clock -> UTC timestamp
  function stockholmParts(date) {
    var parts = {};
    new Intl.DateTimeFormat("en-US", {
      timeZone: TZ, year: "numeric", month: "numeric", day: "numeric", weekday: "short", timeZoneName: "shortOffset"
    }).formatToParts(date).forEach(function (p) { parts[p.type] = p.value; });
    var off = (parts.timeZoneName || "GMT+1").match(/GMT([+-]\d+)(?::(\d+))?/);
    var offMin = off ? parseInt(off[1], 10) * 60 + (off[2] ? Math.sign(parseInt(off[1], 10)) * parseInt(off[2], 10) : 0) : 60;
    return { y: +parts.year, m: +parts.month, d: +parts.day, wd: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday), off: offMin };
  }

  function nextWeekly(weekday, time) {
    var hm = (time || "20:00").split(":");
    var now = Date.now();
    for (var i = 0; i <= 8; i++) {
      var p = stockholmParts(new Date(now + i * 86400000));
      if (p.wd !== weekday) continue;
      var ts = Date.UTC(p.y, p.m - 1, p.d, +hm[0], +hm[1]) - p.off * 60000;
      if (ts > now) return ts;
    }
    return null;
  }

  function bookHref(cfg, label) {
    if (cfg.bookingUrl) return cfg.bookingUrl;
    if (cfg.email) return "mailto:" + cfg.email + "?subject=" + encodeURIComponent("Boka plats: " + label);
    return null;
  }

  // ---------- live card ----------
  function setSteps(current, done) {
    var idx = STEPS.indexOf(current);
    $$("[data-step]").forEach(function (li, i) {
      li.classList.remove("is-done", "is-active");
      if (done || i < idx) li.classList.add("is-done");
      else if (i === idx) li.classList.add("is-active");
      if (i === idx && !done) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    });
  }

  function blurFor(progress) {
    if (progress >= 1) return 0;
    if (progress < 0.25) return 18;
    if (progress < 0.5) return 12;
    if (progress < 0.75) return 7;
    return 3;
  }

  function initLive(cfg) {
    var b = cfg.activeBuild;
    var isExample = !b;
    var start, end, step, name;

    if (isExample) {
      // Clearly labelled demo: counts down from 31:12:08 on each page load.
      end = Date.now() + (31 * 3600 + 12 * 60 + 8) * 1000;
      start = end - 48 * 3600 * 1000;
      step = "design";
      name = "Hemlig startup #07";
      var ex = $("[data-preview-img]");
      ex.src = "/img/glod.jpg"; ex.hidden = false; $("[data-mock]").hidden = true;
    } else {
      start = new Date(b.start).getTime();
      end = start + (b.hours || 48) * 3600 * 1000;
      step = b.step || "brief";
      name = b.name || "Hemlig startup";
      $("[data-live-label]").lastChild.textContent = "Byggs just nu";
      $("[data-live-meta]").textContent = "Start " + fmtTime(new Date(start)) + " · " + fmtDate(new Date(start));
      if (b.preview && !b.secret) {
        var img = $("[data-preview-img]");
        img.src = b.preview;
        img.hidden = false;
        $("[data-mock]").hidden = true;
      }
    }
    $("[data-live-name]").textContent = name;

    var clockEl = $("[data-live-clock]");
    clockEl.textContent = "";
    var setClock = ledFor(clockEl);
    var clock = { set textContent(v) { setClock(v); clockEl.setAttribute("aria-label", v); } };
    var label = $("[data-live-clock-label]");
    var sharpen = $("[data-sharpen]");
    var target = $("[data-preview-img]").hidden ? $("[data-mock]") : $("[data-preview-img]");

    function tick() {
      var now = Date.now();
      var dur = end - start;
      var progress = Math.min(1, Math.max(0, (now - start) / dur));

      if (!isExample && b.waitingForMaterial) {
        clock.textContent = hms(dur);
        label.textContent = "Väntar på material från kund";
        sharpen.textContent = "Klockan startar när allt är inne";
        setSteps("brief", false);
        target.style.filter = "blur(18px)";
        return;
      }
      if (!isExample && b.paused) {
        var at = b.pausedAt ? new Date(b.pausedAt).getTime() : now;
        clock.textContent = hms(end - at);
        label.textContent = "Pausad, väntar på svar från kund";
        sharpen.textContent = "Klockan står still under pausen";
        setSteps(step, false);
        return;
      }

      var left = end - now;
      if (left <= 0) {
        clock.textContent = "00:00:00";
        label.textContent = "Levererad";
        sharpen.textContent = b && b.url ? "Live: " + b.url.replace(/^https?:\/\//, "") : "Sidan är live";
        setSteps("live", true);
        target.style.filter = "none";
        return;
      }

      clock.textContent = hms(left);
      label.textContent = "kvar till leverans";
      setSteps(step, false);
      target.style.filter = "blur(" + blurFor(progress) + "px)";

      var nextQ = start + Math.ceil(progress * 4 + 1e-9) / 4 * dur;
      sharpen.textContent = nextQ >= end ? "Avtäckning när klockan når noll" : "Nästa skärpning om " + hms(nextQ - now);
    }
    tick();
    setInterval(tick, 1000);
  }

  // ---------- queue ----------
  var STATUS = {
    ledig: { text: "Ledig", cls: "tag--free" },
    bokad: { text: "Bokad", cls: "tag--taken" },
    pagar: { text: "Pågår", cls: "tag--running" },
    "pågår": { text: "Pågår", cls: "tag--running" }
  };

  function renderSlots(cfg) {
    var ul = $("[data-slots]");
    var now = Date.now();
    var slots = (cfg.slots || []).filter(function (s) {
      var end = new Date(s.start).getTime() + (s.hours || 48) * 3600000;
      return end > now;
    });
    ul.innerHTML = "";

    if (!slots.length) {
      var li = document.createElement("li");
      li.className = "slot slot--empty";
      li.textContent = cfg._offline ? "Kunde inte hämta platserna just nu. Ladda om sidan om en stund." : "Alla platser är tagna. Nya släpps vid nästa släpp.";
      ul.appendChild(li);
      return;
    }

    slots.forEach(function (s) {
      var d = new Date(s.start);
      var st = STATUS[s.status] || STATUS.ledig;
      var li = document.createElement("li");
      li.className = "slot";

      var info = document.createElement("div");
      var when = document.createElement("p");
      when.className = "slot__when";
      when.textContent = cap(fmtDate(d)) + ", " + fmtTime(d);
      var sub = document.createElement("p");
      sub.className = "slot__sub";
      sub.textContent = (s.hours || 48) + " h · leverans senast " + fmtDate(new Date(d.getTime() + (s.hours || 48) * 3600000)) + " " + fmtTime(new Date(d.getTime() + (s.hours || 48) * 3600000));
      info.appendChild(when);
      info.appendChild(sub);

      var pill = document.createElement("span");
      pill.className = "tag " + st.cls;
      pill.textContent = st.text;

      var btn = document.createElement("a");
      btn.className = "btn btn--small";
      if (st === STATUS.ledig) {
        var href = bookHref(cfg, cap(fmtDate(d)) + " " + fmtTime(d));
        if (href) { btn.href = href; btn.textContent = "Boka"; }
        else { btn.setAttribute("aria-disabled", "true"); btn.textContent = "Bokning öppnar snart"; }
      } else {
        btn.className = "btn btn--small btn--ghost";
        btn.setAttribute("aria-disabled", "true");
        btn.textContent = st.text;
      }

      li.appendChild(info);
      li.appendChild(pill);
      li.appendChild(btn);
      ul.appendChild(li);
    });
  }

  function initDrop(cfg) {
    var drop = cfg.drop || { weekday: 0, time: "20:00" };
    var days = ["söndag", "måndag", "tisdag", "onsdag", "torsdag", "fredag", "lördag"];
    $("[data-drop-label]").textContent = "Nya platser släpps " + days[drop.weekday] + " " + drop.time;
    var el = $("[data-drop-clock]");
    function tick() {
      var ts = nextWeekly(drop.weekday, drop.time);
      el.textContent = ts ? "om " + dhm(ts - Date.now()) : "—";
    }
    tick();
    setInterval(tick, 30000);

    var notify = $("[data-notify]");
    var href = cfg.notifyUrl || (cfg.email ? "mailto:" + cfg.email + "?subject=" + encodeURIComponent("Påminn mig om nya platser") : null);
    if (href) { notify.href = href; notify.hidden = false; }
  }

  // ---------- archive ----------
  function renderArchive(cfg) {
    var items = cfg.archive || [];
    if (!items.length) return;
    var ul = $("[data-archive]");
    ul.innerHTML = "";
    items.forEach(function (it) {
      var li = document.createElement("li");
      var a = document.createElement(it.url ? "a" : "span");
      if (it.url) { a.href = it.url; a.target = "_blank"; a.rel = "noopener"; }
      a.textContent = it.name;
      var t = document.createElement("span");
      t.className = "archive__time mono";
      t.textContent = "Levererad på " + it.deliveredIn;
      li.appendChild(a);
      li.appendChild(t);
      ul.appendChild(li);
    });
  }


  // ---------- loader: 00h -> 48h ----------
  function initLoader() {
    var el = $("[data-loader]");
    if (!el) return;
    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var seen = false;
    try { seen = sessionStorage.getItem("48h-loaded") === "1"; } catch (e) {}
    if (reduce || seen) { el.classList.add("is-done"); return; }
    var setNum = ledFor($("[data-loader-num]"));
    var t0 = performance.now(), dur = 1100;
    function step(t) {
      var k = Math.min(1, (t - t0) / dur);
      var eased = 1 - Math.pow(1 - k, 3);
      setNum(pad(Math.round(48 * eased)));
      if (k < 1) requestAnimationFrame(step);
      else setTimeout(function () { el.classList.add("is-done"); }, 250);
    }
    requestAnimationFrame(step);
    try { sessionStorage.setItem("48h-loaded", "1"); } catch (e) {}
  }

  // ---------- nav ----------
  function initNav() {
    var nav = $(".nav");
    function onScroll() { nav.classList.toggle("is-scrolled", window.scrollY > 40); }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  function initNavStatus(cfg) {
    var txt = $("[data-nav-status-text]");
    if (!txt) return;
    function tick() {
      var b = cfg.activeBuild, now = Date.now();
      if (b && !b.waitingForMaterial) {
        var end = new Date(b.start).getTime() + (b.hours || 48) * 3600000;
        if (end > now) { txt.textContent = "Byggs just nu · " + hms(end - now); return; }
      }
      var next = (cfg.slots || []).map(function (s) { return new Date(s.start).getTime(); })
        .filter(function (t) { return t > now; }).sort(function (a, b) { return a - b; })[0];
      txt.textContent = next ? "Nästa bygge startar om " + (next - now > 86400000 ? dhm(next - now) : hms(next - now)) : "Nya platser kommer snart";
    }
    tick();
    setInterval(tick, 1000);
  }

  // ---------- story: scroll = 48 hours ----------
  function initStory() {
    var story = $("[data-story]");
    if (!story) return;
    var stage = $(".stage", story);
    var clock = $("[data-story-clock]");
    clock.textContent = "";
    var setClock = ledFor(clock);
    var hour = $("[data-story-hour]");
    var steps = $$("[data-story-steps] li");
    var bar = $("[data-story-bar]");
    var last = -1, ticking = false;

    function update() {
      ticking = false;
      var r = story.getBoundingClientRect();
      var total = story.offsetHeight - window.innerHeight;
      var p = total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 0;
      // Brief, Text, Design share the first 97 % of the scroll; Live is the end state.
      var stageIdx = p >= 0.97 ? 3 : Math.min(2, Math.floor(p / (0.97 / 3)));
      story.style.setProperty("--p", p.toFixed(4));
      if (bar) bar.style.setProperty("--p", p.toFixed(4));
      var left = Math.round(48 * 3600 * (1 - p)) * 1000;
      setClock(hms(left));
      hour.textContent = "Timme " + pad(Math.min(48, Math.floor(48 * p)));
      if (stageIdx === 2) {
        var local = (p - 2 * 0.97 / 3) / (0.97 / 3);
        stage.style.setProperty("--sb", (6 * (1 - local)).toFixed(2) + "px");
      }
      if (stageIdx !== last) {
        last = stageIdx;
        stage.setAttribute("data-stage", String(stageIdx));
        steps.forEach(function (li, i) { li.classList.toggle("is-active", i === stageIdx); });
      }
    }
    function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
  }


  // ---------- example mockups: render at 1280px, scale to frame ----------
  function initMinis() {
    var frames = $$("[data-mini-frame]");
    if (!frames.length) return;
    function fit() {
      frames.forEach(function (f) {
        var m = f.firstElementChild;
        if (m) m.style.setProperty("--s", (f.clientWidth / 1280).toFixed(4));
      });
    }
    fit();
    if (window.ResizeObserver) { var ro = new ResizeObserver(fit); frames.forEach(function (f) { ro.observe(f); }); }
    else window.addEventListener("resize", fit);
  }


  // ---------- capacity per week + intro price ----------
  function isoWeek(date) {
    var p = stockholmParts(date);
    var d = new Date(Date.UTC(p.y, p.m - 1, p.d));
    var day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - day);
    var y0 = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return { year: d.getUTCFullYear(), week: Math.ceil(((d - y0) / 86400000 + 1) / 7) };
  }

  function renderWeeks(cfg) {
    var ul = $("[data-weeks]");
    if (!ul) return;
    if (cfg._offline) { ul.hidden = true; return; }
    var now = Date.now(), slots = cfg.slots || [];
    ul.innerHTML = "";
    for (var i = 0; i < 4; i++) {
      var w = isoWeek(new Date(now + i * 7 * 86400000));
      var inWeek = slots.filter(function (s) {
        var t = new Date(s.start); var k = isoWeek(t);
        return k.year === w.year && k.week === w.week && t.getTime() + (s.hours || 48) * 3600000 > now;
      });
      var free = inWeek.filter(function (s) { return (s.status || "ledig") === "ledig"; }).length;
      var li = document.createElement("li");
      var label, cls;
      if (!inWeek.length) { label = i === 0 ? "Inga platser kvar" : "Släpps snart"; cls = "is-soon"; if (i === 0) cls = "is-full"; }
      else if (!free) { label = "Fullbokat"; cls = "is-full"; }
      else { label = free + " av " + inWeek.length + " kvar"; cls = free === 1 ? "is-last" : "is-free"; }
      if (i === 0 || (i === 1 && !document.__signSet)) {
        var sign = document.querySelector("[data-truck-sign]"), sign2 = document.querySelector("[data-truck-sign2]");
        if (sign && sign2 && inWeek.length) {
          sign.textContent = free ? "ÖPPET" : "FULLBOKAT";
          sign2.textContent = free ? free + " KVAR V." + w.week : "V." + w.week;
          document.__signSet = true;
        }
      }
      li.className = cls;
      li.innerHTML = '<span class="mono">v. ' + w.week + '</span><b></b>';
      li.querySelector("b").textContent = label;
      ul.appendChild(li);
    }
  }

  function renderIntro(cfg) {
    var it = cfg.intro;
    if (!it || !it.total || (it.taken || 0) >= it.total) return;
    var left = it.total - (it.taken || 0);
    var chip = $("[data-intro]"), card = $("[data-intro-card]");
    if (chip) {
      $("[data-intro-text]").textContent = "Lanseringspris " + it.price + " för de " + it.total + " första · " + left + " kvar";
      chip.hidden = false;
    }
    if (card) {
      $("[data-intro-was]").textContent = (cfg.prices && cfg.prices.standard) || "20 000 kr";
      $("[data-intro-left]").textContent = left + " av " + it.total + " kvar till lanseringspris, mot att sidan får visas som case";
      $("[data-price-standard]").textContent = it.price;
      card.hidden = false;
    }
  }




  // ---------- shared: what is the real clock counting to? ----------
  function clockTarget(cfg) {
    var now = Date.now(), b = cfg.activeBuild;
    if (b && !b.waitingForMaterial) {
      var st = new Date(b.start).getTime(), end = st + (b.hours || 48) * 3600000;
      if (st <= now && end > now) return { mode: "build", start: st, end: end, hours: b.hours || 48, label: "Levereras om" };
    }
    var next = (cfg.slots || []).map(function (s) { return new Date(s.start).getTime(); })
      .filter(function (t) { return t > now; }).sort(function (a, c) { return a - c; })[0];
    if (next) return { mode: "next", end: next, label: "Nästa bygge startar om" };
    var drop = cfg.drop || { weekday: 0, time: "20:00" };
    var ts = nextWeekly(drop.weekday, drop.time);
    return ts ? { mode: "drop", end: ts, label: "Nya platser släpps om" } : null;
  }

  // ---------- hero: LED countdown with seven-segment digits ----------
  var SEG = { 0: "abcdef", 1: "bc", 2: "abdeg", 3: "abcdg", 4: "bcfg", 5: "acdfg", 6: "acdefg", 7: "abc", 8: "abcdefg", 9: "abcdfg" };
  function segPolys() {
    var t = 6.4, g = 1.1, x0 = 3, x1 = 35, y0 = 3, ym = 33, y1 = 63;
    function h(y) { var a = x0 + g, b = x1 - g; return [a + t / 2, y, a + t, y - t / 2, b - t, y - t / 2, b - t / 2, y, b - t, y + t / 2, a + t, y + t / 2]; }
    function v(x, ya, yb) { var a = ya + g, b = yb - g; return [x, a + t / 2, x + t / 2, a + t, x + t / 2, b - t, x, b - t / 2, x - t / 2, b - t, x - t / 2, a + t]; }
    return { a: h(y0), g: h(ym), d: h(y1), f: v(x0, y0, ym), b: v(x1, y0, ym), e: v(x0, ym, y1), c: v(x1, ym, y1) };
  }

  // ---------- seven-segment renderer, shared by every clock on the page ----------
  function ledFor(host, units) {
    var NS = "http://www.w3.org/2000/svg", P = segPolys(), digits = [], key = null;
    var svg = host.tagName.toLowerCase() === "svg" ? host : host.appendChild(document.createElementNS(NS, "svg"));
    svg.setAttribute("aria-hidden", "true");
    svg.classList.add("led7");
    function el(tag, attrs) { var n = document.createElementNS(NS, tag); for (var k in attrs) n.setAttribute(k, attrs[k]); return n; }
    function build(str) {
      svg.textContent = ""; digits = [];
      var x = 0, groupStart = 0, gi = 0, names = units || [];
      function unit() {
        if (!names[gi]) return;
        var u = el("text", { "class": "led__unit", x: groupStart + (x - groupStart - 8) / 2, y: 84, "text-anchor": "middle" });
        u.textContent = names[gi]; svg.appendChild(u);
      }
      str.split("").forEach(function (ch) {
        if (ch === ":") {
          unit(); gi++;
          svg.appendChild(el("circle", { "class": "led__colon", cx: x + 4, cy: 21, r: 3.6 }));
          svg.appendChild(el("circle", { "class": "led__colon", cx: x + 1, cy: 45, r: 3.6 }));
          x += 22; groupStart = x; return;
        }
        var g = el("g", { transform: "translate(" + x + " 0) skewX(-7)" }), segs = {};
        "abcdefg".split("").forEach(function (k) { var p = el("polygon", { "class": "s", points: P[k].join(" ") }); g.appendChild(p); segs[k] = p; });
        svg.appendChild(g); digits.push({ segs: segs, ch: null }); x += 46;
      });
      unit();
      svg.setAttribute("viewBox", "-6 -4 " + (x + 2) + " " + (units ? 92 : 74));
    }
    return function (str) {
      var k = str.replace(/\d/g, "0");
      if (k !== key) { key = k; build(str); }
      var d = 0;
      str.split("").forEach(function (ch) {
        if (ch === ":") return;
        var dg = digits[d++]; if (ch === dg.ch) return; dg.ch = ch;
        var on = SEG[ch] || "";
        for (var s in dg.segs) dg.segs[s].classList.toggle("on", on.indexOf(s) >= 0);
      });
    };
  }

  function initLed(cfg) {
    var box = $("[data-led]");
    if (!box) return;
    var svg = $("[data-led-digits]"), label = $("[data-led-label]"), screen = $("[data-led-screen]");
    var setLed = ledFor(svg, ["tim", "min", "sek"]), lastMode = "";
    var target = null, lastMin = -1;
    function tick() {
      if (!target || target.end <= Date.now()) target = clockTarget(cfg);
      if (!target) { box.hidden = true; return; }
      box.hidden = false;
      var left = Math.max(0, Math.floor((target.end - Date.now()) / 1000));
      var hh = Math.floor(left / 3600), mm = Math.floor(left / 60) % 60, ss = left % 60;
      setLed((hh < 10 ? "0" : "") + hh + ":" + pad(mm) + ":" + pad(ss));
      if (target.mode !== lastMode) { lastMode = target.mode; label.textContent = target.label; }
      if (mm !== lastMin) {
        lastMin = mm;
        screen.setAttribute("aria-label", target.label + " " + hh + " timmar och " + mm + " minuter");
      }
    }
    tick();
    setInterval(tick, 1000);

    var nav = $("[data-nav-status]");
    if (nav && "IntersectionObserver" in window) {
      new IntersectionObserver(function (en) { nav.classList.toggle("is-tucked", en[0].isIntersecting); }, { rootMargin: "-80px 0px 0px 0px" }).observe(box);
    }
  }

  // ---------- final: blurred 48-hour dial ----------
  function initDial(cfg) {
    var final = $(".final"), dial = $(".dial");
    if (!final || !dial) return;
    var hH = $("[data-dial-h]"), hM = $("[data-dial-m]"), hS = $("[data-dial-s]"), arc = $("[data-dial-arc]");
    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function setSecond() {
      var d = new Date(), sec = d.getSeconds() + d.getMilliseconds() / 1000;
      if (reduce) hS.style.transform = "rotate(" + (sec * 6).toFixed(1) + "deg)";
      else { var dl = "-" + sec.toFixed(2) + "s"; hS.style.animationDelay = dl; final.style.setProperty("--sd", dl); }
    }
    function update() {
      var t = clockTarget(cfg), frac = 0, now = Date.now();
      if (t && t.mode === "build") frac = Math.min(1, (now - t.start) / (t.end - t.start));
      var elapsedH = frac * (t && t.hours ? t.hours : 48);
      hH.style.transform = "rotate(" + (elapsedH / 48 * 360).toFixed(2) + "deg)";
      hM.style.transform = "rotate(" + ((elapsedH * 60) % 60 / 60 * 360).toFixed(2) + "deg)";
      var rem = Math.max(0, 1 - elapsedH / 48);
      arc.setAttribute("stroke-dasharray", rem.toFixed(4) + " 1");
      arc.setAttribute("stroke-dashoffset", (-(1 - rem)).toFixed(4));
    }
    setSecond(); update();
    setInterval(update, 20000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) setSecond(); });
    if (!reduce && "IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (en) {
        if (en[0].isIntersecting) { setSecond(); final.classList.add("is-rack"); io.disconnect(); }
      }, { threshold: 0.55 });
      io.observe(final);
    }
  }

  // ---------- queue: random arrivals, no repeating pattern ----------
  function initQueue() {
    var svg = $(".queue");
    if (!svg) return;
    var R = Math.random;
    var FRONT = 376, GAP = 74, EXIT = 470, START = -430, MIN = 58;
    var all = $$(".q", svg).map(function (el) {
      var kind = el.getAttribute("data-kind");
      var c = {
        el: el, kind: kind, bob: $(".q__bob", el), face: $(".q__face", el), prop: $(".q__prop", el),
        blink: $(".blink", el), x: START, v: 0, state: "off", jit: 0, tgt: null, react: 0, t: 0, look: 0, looking: false
      };
      if (c.blink) { c.blink.style.animationDuration = (3.6 + R() * 3).toFixed(2) + "s"; c.blink.style.animationDelay = (-R() * 5).toFixed(2) + "s"; }
      return c;
    });
    if (!all.length) return;
    var line = [], leaving = [], recent = [], spawnT = 1 + R() * 2;

    function pick() {
      var free = all.filter(function (c) { return c.state === "off"; });
      var fresh = free.filter(function (c) { return recent.indexOf(c.kind) < 0; });
      var pool = fresh.length ? fresh : free;
      return pool.length ? pool[Math.floor(R() * pool.length)] : null;
    }
    function remember(c) { recent.push(c.kind); if (recent.length > 4) recent.shift(); }
    function speed(c) { return c.kind === "man" ? 30 + R() * 10 : c.kind === "girl" ? 80 + R() * 30 : 58 + R() * 34; }
    function bobRate(c, walking) {
      var d = walking ? (c.kind === "man" ? 0.95 : c.kind === "girl" ? 0.42 : 0.5 + R() * 0.15) : 1.15 + R() * 0.8;
      c.bob.style.animationDuration = d.toFixed(2) + "s";
    }
    function face(c, back) { c.looking = back; c.face.setAttribute("transform", back ? "translate(48 0) scale(-1 1)" : ""); }
    function place(c) { c.el.style.transform = "translateX(" + c.x.toFixed(1) + "px)"; }
    function enter(c, x) {
      c.state = "line"; c.x = x; c.v = 0; c.sp = speed(c); c.jit = (R() - 0.5) * 12; c.tgt = null; c.react = 0;
      c.look = 3 + R() * 7; c.walking = null; c.el.style.opacity = 1; c.prop.style.opacity = 0; face(c, false);
      line.push(c); remember(c);
    }

    // start with a random, partly filled line
    all.forEach(function (c) { c.el.style.opacity = 0; place(c); });
    var n = 2 + Math.floor(R() * 4);
    for (var i = 0; i < n; i++) { var c0 = pick(); if (c0) enter(c0, FRONT - i * GAP); }
    line.forEach(function (c, i) { c.x = FRONT - i * GAP + (i ? c.jit : 0); place(c); });

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      if (line[0]) line[0].prop.style.opacity = 1;
      return;
    }

    function stepLine(c, i, dt) {
      var target = FRONT - i * GAP + (i ? c.jit : 0);
      if (c.tgt === null || Math.abs(target - c.tgt) > 1) { if (c.tgt !== null) c.react = 0.15 + R() * 0.9; c.tgt = target; }
      var gapTo = c.tgt - c.x;
      var walking = false;
      if (c.react > 0) c.react -= dt;
      else if (gapTo > 0.4) {
        var want = Math.min(c.sp, 6 + gapTo * 2.4);
        c.v += (want - c.v) * Math.min(1, 3.5 * dt);
        c.x += Math.min(c.v * dt, gapTo);
        walking = true;
      } else c.v = 0;
      var ahead = line[i - 1];
      if (ahead && c.x > ahead.x - MIN) { c.x = ahead.x - MIN; c.v *= 0.5; }
      if (walking !== c.walking) { c.walking = walking; bobRate(c, walking); if (walking && c.looking) face(c, false); }

      if (!walking && i > 0 && c.x > -10) {
        c.look -= dt;
        if (c.look <= 0) {
          if (c.looking) { face(c, false); c.look = 3 + R() * 9; }
          else { face(c, true); c.look = 0.7 + R() * 1.4; }
        }
      }
      if (i === 0 && !walking && gapTo <= 0.4 && c.react <= 0) {
        if (c.state === "line") {
          c.state = "serve"; c.t = (c.kind === "man" ? 3.5 : 2.4) + R() * 3.2; face(c, false);
          svg.classList.add("is-serving");
        } else if (c.state === "serve") {
          c.t -= dt;
          if (c.t <= 0) { c.state = "got"; c.t = 0.6 + R() * 0.9; c.prop.style.opacity = 1; svg.classList.remove("is-serving"); }
        } else if (c.state === "got") {
          c.t -= dt;
          if (c.t <= 0) { c.state = "leave"; c.v = 0; c.sp = speed(c); bobRate(c, true); line.shift(); leaving.push(c); }
        }
      }
      place(c);
    }

    function stepLeave(c, dt) {
      c.v += (c.sp * 0.8 - c.v) * Math.min(1, 3 * dt);
      c.x += c.v * dt;
      c.el.style.opacity = Math.max(0, Math.min(1, (EXIT - c.x) / 50)).toFixed(2);
      place(c);
      if (c.x >= EXIT) { c.state = "off"; c.x = START; c.el.style.opacity = 0; c.prop.style.opacity = 0; place(c); return false; }
      return true;
    }

    var running = true, last = 0;
    function tick(ts) {
      if (!running) return;
      var dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016;
      last = ts;
      spawnT -= dt;
      if (spawnT <= 0) {
        var cap = 3 + Math.floor(R() * 3);
        var lastIn = line[line.length - 1];
        if (line.length < cap && (!lastIn || lastIn.x > START + 120)) {
          var c = pick();
          if (c) enter(c, START);
          spawnT = R() < 0.3 ? 0.7 + R() * 1.6 : 2.4 + R() * 5.5;
        } else spawnT = 0.8 + R() * 2.2;
      }
      for (var i = 0; i < line.length; i++) stepLine(line[i], i, dt);
      leaving = leaving.filter(function (c) { return stepLeave(c, dt); });
      requestAnimationFrame(tick);
    }
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (en) {
        var vis = en[0].isIntersecting;
        if (vis && !running) { running = true; last = 0; requestAnimationFrame(tick); }
        else if (!vis) running = false;
      }).observe(svg);
    }
    requestAnimationFrame(tick);
  }

  // ---------- birds: free flight, random landings on the truck ----------
  function initBirds() {
    var svg = $(".queue");
    if (!svg) return;
    var els = $$(".bird", svg);
    if (!els.length) return;
    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var spots = [[56, 44.5], [106, 44.5], [20, 78.5], [158, 78.5]];
    var taken = {};
    var R = Math.random;
    var birds = els.map(function (el, i) {
      return {
        el: el, fly: $(".bird__fly", el), perch: $(".bird__perch", el),
        wn: $(".bird__wn", el), wf: $(".bird__wf", el), head: $(".bird__head", el),
        x: 260 + i * 140, y: -18 - i * 10, vx: i ? -40 : 40, vy: 0,
        th: i * 2.6, om: 0.26 + i * 0.05, dir: 1, mode: "fly",
        timer: 3 + R() * 3 + i * 6, spot: null, phase: R() * 6, peckT: 0, peck: 0, tk: 0
      };
    });

    function draw(b) {
      b.el.setAttribute("transform", "translate(" + b.x.toFixed(2) + " " + b.y.toFixed(2) + ") scale(" + (b.dir * 1.15).toFixed(2) + " 1.15)");
    }
    function setPerched(b, on) {
      b.fly.style.display = on ? "none" : "";
      b.perch.style.display = on ? "" : "none";
    }
    if (reduce) {
      birds.forEach(function (b, i) { var s = spots[i]; b.x = s[0]; b.y = s[1]; setPerched(b, true); draw(b); });
      return;
    }

    var running = true, last = 0, t = 0;
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (en) {
        var vis = en[0].isIntersecting;
        if (vis && !running) { running = true; last = 0; requestAnimationFrame(tick); }
        else if (!vis) running = false;
      }).observe(svg);
    }

    function orbit(b) {
      return [330 + 290 * Math.cos(b.th), -6 + 22 * Math.sin(2 * b.th) + 8 * Math.sin(t * 0.6 + b.om * 9)];
    }

    function step(b, dt) {
      b.timer -= dt;
      if (b.mode === "perch") {
        b.peckT -= dt;
        if (b.peckT <= 0) { b.peck = 1; b.peckT = 0.8 + R() * 1.8; if (R() < 0.35) b.dir *= -1; }
        b.peck = Math.max(0, b.peck - dt * 3.2);
        var a = Math.sin(b.peck * Math.PI) * 28;
        b.head.setAttribute("transform", "rotate(" + a.toFixed(1) + " 4 -7)");
        if (b.timer <= 0) {
          b.mode = "takeoff"; delete taken[b.spot]; b.spot = null; b.tk = 0;
          b.vx = b.dir * (35 + R() * 20); b.vy = -70 - R() * 20;
          b.th = Math.atan2(0, b.x - 330) + (b.dir > 0 ? 0.4 : -0.4);
          b.timer = 7 + R() * 10;
          setPerched(b, false);
        }
        draw(b);
        return;
      }

      var tx, ty, maxV, k;
      b.th += b.om * dt * (1 + 0.25 * Math.sin(t * 0.3 + b.phase));
      if (b.mode === "fly") {
        var o = orbit(b); tx = o[0]; ty = o[1]; maxV = 105; k = 1.6;
        if (b.timer <= 0) {
          var free = [0, 1, 2, 3].filter(function (s) { return !taken[s]; });
          if (free.length && R() < 0.85) {
            b.spot = free[Math.floor(R() * free.length)]; taken[b.spot] = true; b.mode = "land";
          } else b.timer = 3 + R() * 4;
        }
      } else if (b.mode === "takeoff") {
        b.tk += dt;
        var o2 = orbit(b); tx = o2[0]; ty = o2[1] - 20; maxV = 115; k = 1.2;
        if (b.tk > 1.4) b.mode = "fly";
      } else {
        tx = spots[b.spot][0]; ty = spots[b.spot][1];
        var dd = Math.hypot(tx - b.x, ty - b.y);
        maxV = Math.min(110, 16 + dd * 1.9); k = 3.2;
        if (dd < 1.4 && Math.hypot(b.vx, b.vy) < 26) {
          b.mode = "perch"; b.x = tx; b.y = ty; b.vx = b.vy = 0;
          b.timer = 2.6 + R() * 4.5; b.peckT = 0.6; setPerched(b, true);
          draw(b); return;
        }
      }
      var dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy) || 1;
      var dvx = dx / d * maxV, dvy = dy / d * maxV;
      var f = Math.min(1, k * dt);
      b.vx += (dvx - b.vx) * f; b.vy += (dvy - b.vy) * f;
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (Math.abs(b.vx) > 6) b.dir = b.vx > 0 ? 1 : -1;

      // wings: power strokes when climbing or braking, glides now and then
      var landing = b.mode === "land" && Math.hypot(dx, dy) < 40;
      var glide = !landing && b.vy > -8 && Math.sin(t * 0.45 + b.phase) > 0.55;
      var freq = landing ? 9 : (b.vy < -15 ? 19 : 15);
      b.phase += freq * dt;
      var ang = glide ? 14 + 3 * Math.sin(t * 2 + b.phase * 0.1) : (landing ? 22 + 34 * Math.sin(b.phase) : 12 + 38 * Math.sin(b.phase));
      b.wn.setAttribute("transform", "rotate(" + (-ang).toFixed(1) + " 0 -8)");
      b.wf.setAttribute("transform", "rotate(" + (-ang * 0.82 + 5).toFixed(1) + " 1 -8)");
      draw(b);
    }

    function tick(ts) {
      if (!running) return;
      var dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016;
      last = ts; t += dt;
      birds.forEach(function (b) { step(b, dt); });
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  // ---------- config-driven text ----------
  function applyConfig(cfg) {
    if (cfg.brand) {
      $$("[data-brand]").forEach(function (el) { el.textContent = cfg.brand; });
    }
    if (cfg.prices) {
      if (cfg.prices.standard) $("[data-price-standard]").textContent = cfg.prices.standard;
      if (cfg.prices.express) $("[data-price-express]").textContent = cfg.prices.express;
      if (cfg.prices.note) $("[data-price-note]").textContent = cfg.prices.note;
      if (cfg.prices.launch && $("[data-price-launch]")) $("[data-price-launch]").textContent = cfg.prices.launch;
      if (cfg.prices.deposit && $("[data-deposit]")) $("[data-deposit]").textContent = cfg.prices.deposit;
    }
    if (cfg.email) {
      var e = $("[data-email-link]");
      e.href = "mailto:" + cfg.email;
      e.textContent = cfg.email;
      e.hidden = false;
    }
    $("[data-year]").textContent = new Date().getFullYear();
  }

  function boot(cfg) {
    applyConfig(cfg);
    initNavStatus(cfg);
    initLive(cfg);
    renderSlots(cfg);
    initDrop(cfg);
    renderArchive(cfg);
    renderWeeks(cfg);
    renderIntro(cfg);
    initLed(cfg);
    initDial(cfg);
  }

  initLoader();
  initNav();
  initStory();
  initMinis();
  initQueue();
  initBirds();

  fetch("/status.json", { cache: "no-store" })
    .then(function (r) { return r.json(); })
    .then(boot)
    .catch(function () { boot({ _offline: true }); });
})();
