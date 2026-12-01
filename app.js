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
    ledig: { text: "Ledig", cls: "pill--free" },
    bokad: { text: "Bokad", cls: "pill--taken" },
    pagar: { text: "Pågår", cls: "pill--running" },
    "pågår": { text: "Pågår", cls: "pill--running" }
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
      pill.className = "pill " + st.cls;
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

  // ---------- config-driven text ----------
  function applyConfig(cfg) {
    if (cfg.brand) {
      $$("[data-brand]").forEach(function (el) { el.textContent = cfg.brand; });
    }
    if (cfg.prices) {
      if (cfg.prices.standard) $("[data-price-standard]").textContent = cfg.prices.standard;
      if (cfg.prices.express) $("[data-price-express]").textContent = cfg.prices.express;
      if (cfg.prices.note) $("[data-price-note]").textContent = cfg.prices.note;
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
    initLive(cfg);
    renderSlots(cfg);
    initDrop(cfg);
    renderArchive(cfg);
  }

  fetch("/status.json", { cache: "no-store" })
    .then(function (r) { return r.json(); })
    .then(boot)
    .catch(function () { boot({}); });
})();
