"use strict";

document.addEventListener("DOMContentLoaded", () => {
  const TZ             = "Europe/Rome";
  const STORAGE_KEY    = "marconi_orari_v9";
  const TEACHER_DOMAIN = "@marconiverona.edu.it";
  const API_BASE       = "https://apps.marconivr.it/orario/api.php";
  const API_LIST_URL   = `${API_BASE}?CVers=-1`;
  const API_CLASS_URL  = cls => `${API_BASE}?class=${encodeURIComponent(cls)}&CVers=-1`;
  const VERIFY_URL     = "/api/teachers/verify"; // your real endpoint

  const DAYS = ["Lunedì","Martedì","Mercoledì","Giovedì","Venerdì"];
  const SLOTS = [
    { label:"1ª ora", start:"08:00", end:"08:50" },
    { label:"2ª ora", start:"08:50", end:"09:40" },
    { label:"3ª ora", start:"09:50", end:"10:50" },
    { label:"4ª ora", start:"10:50", end:"11:45" },
    { label:"5ª ora", start:"12:00", end:"12:50" },
    { label:"6ª ora", start:"12:50", end:"13:40" },
    { label:"7ª ora", start:"13:40", end:"14:30" },
  ];
  let CLASSES   = [];
  let schedules = {};
  const pending = new Map();
  const screens = Object.fromEntries(
    [...document.querySelectorAll(".screen")].map(el => [el.dataset.screen, el])
  );
  let currentScreen = "landing";

  function showScreen(name) {
    if (name === currentScreen) return;
    const outEl = screens[currentScreen];
    const inEl  = screens[name];
    if (!outEl || !inEl) return;
    outEl.classList.add("is-exiting");
    setTimeout(() => {
      outEl.hidden = true;
      outEl.classList.remove("is-exiting");
    }, 260);
    inEl.hidden = false;
    inEl.classList.add("is-entering");
    setTimeout(() => inEl.classList.remove("is-entering"), 260);

    currentScreen = name;
    window.scrollTo(0, 0);
  }
  document.querySelectorAll(".role-card").forEach(card => {
    card.addEventListener("click", () => {
      const target = card.dataset.target;
      card.style.transform = "scale(.97)";
      setTimeout(() => { card.style.transform = ""; showScreen(target); }, 120);
    });
  });

  document.getElementById("studentBack").addEventListener("click", () => showScreen("landing"));
  document.getElementById("teacherBack").addEventListener("click", () => showScreen("landing"));
  function pad2(n) { return String(n).padStart(2, "0"); }
  function parseHM(hm) {
    const [h, m] = hm.split(":").map(Number);
    return h * 60 + m;
  }
  function getRomeParts() {
    const dtf = new Intl.DateTimeFormat("it-IT", {
      timeZone: TZ,
      weekday: "short", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
    });
    return dtf.formatToParts(new Date()).reduce((a, p) => {
      if (p.type !== "literal") a[p.type] = p.value;
      return a;
    }, {});
  }

  function weekdayToIndex(itShort) {
    const w = (itShort || "").toLowerCase();
    if (w.startsWith("lun")) return 0;
    if (w.startsWith("mar")) return 1;
    if (w.startsWith("mer")) return 2;
    if (w.startsWith("gio")) return 3;
    if (w.startsWith("ven")) return 4;
    return -1;
  }

  function getRomeOffsetBadge() {
    try {
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: TZ, timeZoneName: "shortOffset", hour: "2-digit", hourCycle: "h23"
      }).formatToParts(new Date());
      return (parts.find(p => p.type === "timeZoneName") || {}).value || "GMT+1";
    } catch { return "GMT+1"; }
  }

  function updateClock() {
    const p = getRomeParts();
    const timeStr = `${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}`;
    const shortTime = `${pad2(p.hour)}:${pad2(p.minute)}`;
    const dateStr = `${pad2(p.day)}/${pad2(p.month)}/${p.year}`;
    const weekday = DAYS[weekdayToIndex(p.weekday)] || p.weekday;
    const dateLabel = `${weekday}, ${pad2(p.day)}/${pad2(p.month)}/${p.year}`;

    el("landingTime").textContent = shortTime;
    el("landingDate").textContent = dateLabel;
    el("sidebarTime").textContent = timeStr;
    el("sidebarDate").textContent = dateStr;
    el("teacherSidebarTime").textContent = timeStr;
    el("teacherSidebarDate").textContent = dateStr;
    el("ttNowLabel").textContent = `Ora: ${shortTime}`;
  }
  function updateNowHighlight() {
    document.querySelectorAll(".tt-slot-inner.is-now")
      .forEach(c => c.classList.remove("is-now"));

    const p = getRomeParts();
    const col = weekdayToIndex(p.weekday);
    if (col < 0) return;
    const mins = Number(p.hour) * 60 + Number(p.minute);

    for (let r = 0; r < SLOTS.length; r++) {
      if (mins >= parseHM(SLOTS[r].start) && mins < parseHM(SLOTS[r].end)) {
        const cell = document.querySelector(`.tt-slot-inner[data-row="${r}"][data-col="${col}"]`);
        if (cell) cell.classList.add("is-now");
        break;
      }
    }
  }

  function tick() {
    updateClock();
    updateNowHighlight();
  }
  function emptyGrid() {
    return Array.from({ length: SLOTS.length }, () => Array(DAYS.length).fill(""));
  }

  function loadSchedules() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      for (const cls of CLASSES) {
        if (!Array.isArray(parsed[cls])) continue;
        schedules[cls] = emptyGrid();
        for (let r = 0; r < SLOTS.length; r++)
          for (let c = 0; c < DAYS.length; c++) {
            const v = parsed[cls]?.[r]?.[c];
            if (typeof v === "string") schedules[cls][r][c] = v;
          }
      }
    } catch {}
  }

  function saveSchedules() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(schedules));
  }

  function norm(s) { return (s || "").trim().toUpperCase(); }

  function getStoredClass() { return norm(localStorage.getItem("studentClass") || ""); }
  function setStoredClass(c) { localStorage.setItem("studentClass", c); }
  function clearStoredClass() { localStorage.removeItem("studentClass"); }
  function extractLessons(text) {
    try { const p = JSON.parse(text); if (Array.isArray(p)) return p; } catch {}
    const idx = text.lastIndexOf("[");
    if (idx < 0) return null;
    try { const p = JSON.parse(text.slice(idx)); return Array.isArray(p) ? p : null; } catch { return null; }
  }

  function apiToGrid(lessons) {
    const grid = emptyGrid();
    const seen = new Set();
    for (const x of lessons || []) {
      const d = Number(x.giorno) - 1;
      const r = Number(x.ora) - 1;
      if (d < 0 || d > 4 || r < 0 || r > 6) continue;
      const text = [x.aula, x.materia].filter(Boolean).map(s => s.trim()).join(" · ");
      if (!text) continue;
      const key = `${d}|${r}|${text}`;
      if (seen.has(key)) continue;
      seen.add(key);
      grid[r][d] = grid[r][d] ? grid[r][d] + "\n" + text : text;
    }
    return grid;
  }

  async function loadClassFromServer(cls, force = false) {
    cls = norm(cls);
    if (!cls) throw new Error("empty class");
    if (!force && schedules[cls]?.some(row => row.some(v => v))) return "cached";
    if (pending.has(cls)) return pending.get(cls);

    const p = (async () => {
      const res = await fetch(API_CLASS_URL(cls));
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const lessons = extractLessons(await res.text()) || [];
      schedules[cls] = apiToGrid(lessons);
      saveSchedules();
      return "fetched";
    })();

    pending.set(cls, p);
    try { return await p; } finally { pending.delete(cls); }
  }
  function renderTable(theadEl, tbodyEl, grid, titleEl, titleText) {
    if (titleEl) titleEl.textContent = titleText;

    const p = getRomeParts();
    const todayCol = weekdayToIndex(p.weekday);
    theadEl.innerHTML = "";
    const headRow = theadEl.insertRow();
    const thTime = document.createElement("th");
    thTime.scope = "col";
    thTime.textContent = "Orario";
    headRow.appendChild(thTime);

    DAYS.forEach((day, di) => {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = day;
      th.setAttribute("aria-label", day);
      if (di === todayCol) th.classList.add("col-today");
      headRow.appendChild(th);
    });
    tbodyEl.innerHTML = "";
    grid.forEach((row, ri) => {
      const tr = tbodyEl.insertRow();

      // Time cell
      const tdTime = document.createElement("td");
      tdTime.className = "tt-time";
      tdTime.innerHTML = `
        <div class="tt-time-num">${SLOTS[ri].label}</div>
        <div class="tt-time-range">${SLOTS[ri].start} – ${SLOTS[ri].end}</div>
      `;
      tr.appendChild(tdTime);
      row.forEach((val, ci) => {
        const td = document.createElement("td");
        td.className = "tt-slot" + (ci === todayCol ? " col-today" : "");

        const inner = document.createElement("div");
        inner.className = "tt-slot-inner" + (val ? " has-content" : "");
        inner.dataset.row = ri;
        inner.dataset.col = ci;
        inner.textContent = val || "—";
        td.appendChild(inner);
        tr.appendChild(td);
      });

      tbodyEl.appendChild(tr);
    });
  }
  const classeSelect     = el("classeSelect");
  const studentLoginBtn  = el("studentLoginBtn");
  const studentRefreshBtn= el("studentRefreshBtn");
  const studentLogoutBtn = el("studentLogoutBtn");
  const studentHint      = el("studentHint");
  const studentEmpty     = el("studentEmpty");
  const studentSkeleton  = el("studentSkeleton");
  const studentTimetable = el("studentTimetable");
  const ttStudentThead   = el("ttStudentThead");
  const ttStudentTbody   = el("ttStudentTbody");
  const ttStudentName    = el("ttStudentName");

  classeSelect.addEventListener("change", () => {
    const hasVal = !!classeSelect.value;
    studentLoginBtn.disabled = !hasVal;
    studentLoginBtn.setAttribute("aria-disabled", String(!hasVal));
  });

  function showStudentState(state) {
    studentEmpty.hidden     = state !== "empty";
    studentSkeleton.hidden  = state !== "loading";
    studentSkeleton.setAttribute("aria-hidden", String(state !== "loading"));
    studentTimetable.hidden = state !== "table";
  }

  function setHint(el, msg, type) {
    el.textContent = msg;
    el.className = "sidebar-hint" + (type ? ` is-${type}` : "");
  }

  async function studentLoginFlow() {
    const cls = norm(classeSelect.value);
    if (!cls) { setHint(studentHint, "Seleziona una classe.", "error"); return; }

    // loading
    studentLoginBtn.classList.add("is-loading");
    studentLoginBtn.disabled = true;
    showStudentState("loading");
    setHint(studentHint, "");

    try {
      await loadClassFromServer(cls, false);
      setStoredClass(cls);

      renderTable(ttStudentThead, ttStudentTbody,
        schedules[cls] || emptyGrid(), ttStudentName, `Classe ${cls}`);

      showStudentState("table");
      updateNowHighlight();
      setHint(studentHint, "Orario caricato.", "success");

      studentLogoutBtn.style.display = "block";
      studentRefreshBtn.style.display = "flex";
    } catch {
      showStudentState("empty");
      setHint(studentHint, "Impossibile caricare l'orario. Riprova.", "error");
    } finally {
      studentLoginBtn.classList.remove("is-loading");
      studentLoginBtn.disabled = !classeSelect.value;
    }
  }

  async function studentRefreshFlow() {
    const cls = norm(classeSelect.value) || getStoredClass();
    if (!cls) return;
    studentRefreshBtn.disabled = true;
    showStudentState("loading");
    try {
      await loadClassFromServer(cls, true);
      renderTable(ttStudentThead, ttStudentTbody,
        schedules[cls] || emptyGrid(), ttStudentName, `Classe ${cls}`);
      showStudentState("table");
      updateNowHighlight();
      setHint(studentHint, "Aggiornato da server.", "success");
    } catch {
      setHint(studentHint, "Errore aggiornamento.", "error");
      showStudentState("table");
    } finally {
      studentRefreshBtn.disabled = false;
    }
  }

  function studentLogout() {
    clearStoredClass();
    classeSelect.value = "";
    studentLoginBtn.disabled = true;
    studentLogoutBtn.style.display = "none";
    studentRefreshBtn.style.display = "none";
    setHint(studentHint, "");
    showStudentState("empty");
  }

  studentLoginBtn.addEventListener("click", studentLoginFlow);
  studentRefreshBtn.addEventListener("click", studentRefreshFlow);
  studentLogoutBtn.addEventListener("click", studentLogout);
  document.querySelectorAll(".role-card").forEach(card => {
    card.addEventListener("click", () => {
      if (card.dataset.target === "student") restoreStudentSession();
    });
  });

  async function restoreStudentSession() {
    const cls = getStoredClass();
    if (!cls || !schedules[cls]) return;
    classeSelect.value = cls;
    studentLoginBtn.disabled = false;
    showStudentState("loading");
    try {
      await loadClassFromServer(cls, false);
      renderTable(ttStudentThead, ttStudentTbody,
        schedules[cls] || emptyGrid(), ttStudentName, `Classe ${cls}`);
      showStudentState("table");
      updateNowHighlight();
      studentLogoutBtn.style.display = "block";
      studentRefreshBtn.style.display = "flex";
    } catch {
      showStudentState("empty");
    }
  }
  const teacherEmailEl   = el("teacherEmail");
  const teacherLoginBtn  = el("teacherLoginBtn");
  const teacherHint      = el("teacherHint");
  const teacherEmpty     = el("teacherEmpty");
  const teacherSkeleton  = el("teacherSkeleton");
  const teacherTimetable = el("teacherTimetable");
  const ttTeacherThead   = el("ttTeacherThead");
  const ttTeacherTbody   = el("ttTeacherTbody");
  const ttTeacherName    = el("ttTeacherName");

  function showTeacherState(state) {
    teacherEmpty.hidden     = state !== "empty";
    teacherSkeleton.hidden  = state !== "loading";
    teacherTimetable.hidden = state !== "table";
  }

  teacherEmailEl.addEventListener("keydown", e => {
    if (e.key === "Enter") teacherLoginBtn.click();
  });

  teacherLoginBtn.addEventListener("click", async () => {
    const email = (teacherEmailEl.value || "").trim().toLowerCase();
    setHint(teacherHint, "");
    teacherEmailEl.removeAttribute("aria-invalid");
    if (!email) {
      teacherEmailEl.setAttribute("aria-invalid", "true");
      setHint(teacherHint, "Inserisci la tua email istituzionale.", "error");
      teacherEmailEl.focus();
      return;
    }
    if (!email.endsWith(TEACHER_DOMAIN)) {
      teacherEmailEl.setAttribute("aria-invalid", "true");
      setHint(teacherHint, `Usa la tua email @marconiverona.edu.it`, "error");
      teacherEmailEl.focus();
      return;
    }

    // Server verify
    teacherLoginBtn.classList.add("is-loading");
    teacherLoginBtn.disabled = true;
    showTeacherState("loading");

    try {
      const res = await fetch(VERIFY_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email })
      });
      const data = await res.json();

      if (!res.ok || !data.ok) {
        // Always generic — never reveal if email exists
        showTeacherState("empty");
        teacherEmailEl.setAttribute("aria-invalid", "true");
        setHint(teacherHint, "Credenziali non valide.", "error");
        return;
      }

      // Success: render teacher timetable from API data
      const grid = data.grid ? data.grid : emptyGrid();
      const name = data.name || email.split("@")[0].replace(".", " ");
      renderTable(ttTeacherThead, ttTeacherTbody, grid, ttTeacherName, `Prof. ${name}`);
      showTeacherState("table");
      updateNowHighlight();
      setHint(teacherHint, "Accesso effettuato.", "success");

    } catch {
      showTeacherState("empty");
      setHint(teacherHint, "Credenziali non valide.", "error");
    } finally {
      teacherLoginBtn.classList.remove("is-loading");
      teacherLoginBtn.disabled = false;
    }
  });

  // ══════════════════════════════════════
  // INIT
  // ══════════════════════════════════════
  function el(id) { return document.getElementById(id); }

  async function init() {
    el("tzBadge").textContent = getRomeOffsetBadge();

    // Load class list
    try {
      const res = await fetch(API_LIST_URL);
      if (!res.ok) throw new Error();
      const data = await res.json();
      CLASSES = Array.isArray(data?.classes) ? data.classes : [];
      if (!CLASSES.length) throw new Error();
    } catch {
      CLASSES = ["1AI","1BI","1CI","1DI","1EI","2AI","2BI","2CI","3CI","4CI","5CI"];
    }

    // Build schedules structure
    for (const c of CLASSES) schedules[c] = emptyGrid();
    loadSchedules();

    // Populate class select
    classeSelect.innerHTML =
      `<option value="">Seleziona classe…</option>` +
      CLASSES.map(c => `<option value="${c}">${c}</option>`).join("");

    // Restore last session label if any
    const stored = getStoredClass();
    if (stored && schedules[stored]) classeSelect.value = stored;

    // Show states
    showStudentState("empty");
    showTeacherState("empty");

    // Start clock
    tick();
    setInterval(tick, 1000);
  }

  init();
});