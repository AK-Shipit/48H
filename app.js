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

    var clock = $("[data-live-clock]");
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
      li.textContent = "Alla platser är tagna. Nya släpps vid nästa släpp.";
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
    var num = $("[data-loader-num]");
    var t0 = performance.now(), dur = 1100;
    function step(t) {
      var k = Math.min(1, (t - t0) / dur);
      var eased = 1 - Math.pow(1 - k, 3);
      num.textContent = pad(Math.round(48 * eased));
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
      clock.textContent = hms(left);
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
  }

  initLoader();
  initNav();
  initStory();
  initMinis();

  fetch("/status.json", { cache: "no-store" })
    .then(function (r) { return r.json(); })
    .then(boot)
    .catch(function () { boot({}); });
})();
