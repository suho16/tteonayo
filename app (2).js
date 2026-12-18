/* 떠나요 오늘! 웹 버전 */
(function () {
  "use strict";

  const FEED_URL = "https://raw.githubusercontent.com/suho16/MY-NI-APP/main/data/festivals.json";
  const STORE_URL = "https://onesto.re/0001014087";
  const REGIONS = ["서울", "경기", "인천", "강원", "충북", "충남", "대전", "세종", "전북", "전남", "광주", "경북", "경남", "대구", "울산", "부산", "제주"];
  const PREFIX = [["충청북", "충북"], ["충청남", "충남"], ["전라북", "전북"], ["전북특별", "전북"], ["전라남", "전남"], ["경상북", "경북"], ["경상남", "경남"]];
  const SEASONS = [
    { key: "spring", label: "봄", months: [3, 4, 5] },
    { key: "summer", label: "여름", months: [6, 7, 8] },
    { key: "fall", label: "가을", months: [9, 10, 11] },
    { key: "winter", label: "겨울", months: [12, 1, 2] },
  ];

  const $ = (s, el = document) => el.querySelector(s);
  const ua = navigator.userAgent;
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/.test(ua);
  const isDesktop = !isIOS && !isAndroid && !/Mobi/.test(ua);

  /** 버튼 사용 횟수 집계 (GoatCounter 이벤트) */
  function track(name) {
    try { if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: name, title: name, event: true }); } catch (e) { }
  }
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 저장 불가 환경 */ } },
  };

  const state = {
    tab: store.get("tab", "month"),
    places: null,
    feed: null,
    feedError: false,
    regions: new Set(store.get("regions", [])),
    query: "",
    saved: store.get("saved", {}),   // id -> 축제 정보
  };

  // ---------- 날짜 ----------
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  function parseDate(s) {
    if (!s) return null;
    s = String(s);
    const m = s.length >= 10 && s[4] === "-" ? s.slice(0, 10).split("-") : [s.slice(0, 4), s.slice(4, 6), s.slice(6, 8)];
    const d = new Date(+m[0], +m[1] - 1, +m[2]);
    return isNaN(d) ? null : d;
  }
  const days = (a, b) => Math.round((b - a) / 86400000);
  const md = d => `${d.getMonth() + 1}.${d.getDate()}`;
  const mdKo = d => `${d.getMonth() + 1}월 ${d.getDate()}일`;
  const ymd = d => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const seasonOf = m => SEASONS.find(s => s.months.includes(m));

  // ---------- 공통 ----------
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const https = u => (u || "").replace(/^http:\/\//, "https://");
  const stripTags = s => String(s || "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();
  function regionOf(addr) {
    const a = (addr || "").trim();
    for (const [p, r] of PREFIX) if (a.startsWith(p)) return r;
    return REGIONS.find(r => a.startsWith(r)) || null;
  }
  function regionMatch(addr) {
    if (!state.regions.size || (addr || "").trim().startsWith("전국")) return true;
    const r = regionOf(addr);
    return !r || state.regions.has(r);
  }
  function regionLabel() {
    if (!state.regions.size) return "전국";
    const s = REGIONS.filter(r => state.regions.has(r));
    return s.length <= 3 ? s.join("·") : `${s.slice(0, 2).join("·")} 외 ${s.length - 2}곳`;
  }
  const mapUrl = q => "https://map.naver.com/p/search/" + encodeURIComponent(q.trim());
  let toastTimer;
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 2200);
  }

  const ICON = {
    pin: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2C8.1 2 5 5.1 5 9c0 5.2 7 13 7 13s7-7.8 7-13c0-3.9-3.1-7-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>',
    cal: '<svg viewBox="0 0 24 24" width="13" height="13"><path fill="currentColor" d="M7 2v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2H7zm-2 8h14v10H5V10z"/></svg>',
    heart: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 21.4l-1.5-1.3C5.4 15.4 2 12.3 2 8.5 2 5.4 4.4 3 7.5 3c1.7 0 3.4.8 4.5 2.1C13.1 3.8 14.8 3 16.5 3 19.6 3 22 5.4 22 8.5c0 3.8-3.4 6.9-8.5 11.6L12 21.4z"/></svg>',
    search: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M15.5 14h-.8l-.3-.3A6.5 6.5 0 1 0 9.5 16a6.5 6.5 0 0 0 4.2-1.6l.3.3v.8l5 5 1.5-1.5-5-5zm-6 0a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9z"/></svg>',
    share: '<svg viewBox="0 0 24 24" width="22" height="22"><path fill="currentColor" d="M12 2l-4 4h3v9h2V6h3l-4-4zM5 10v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V10h-2v10H7V10H5z"/></svg>',
  };

  // ---------- 데이터 ----------
  async function loadPlaces() {
    const r = await fetch("places.json");
    state.places = await r.json();
  }
  async function loadFeed() {
    try {
      const r = await fetch(FEED_URL, { cache: "no-cache" });
      if (!r.ok) throw new Error(r.status);
      const j = await r.json();
      state.feed = j; state.feedError = false;
      store.set("feedCache", j);
    } catch (e) {
      const c = store.get("feedCache", null);
      if (c) { state.feed = c; c._cached = true; } else state.feedError = true;
    }
  }
  function festivals() {
    const items = (state.feed && state.feed.items) || [];
    return items.map(o => {
      const start = parseDate(o.start); if (!start) return null;
      const end = parseDate(o.end) || start;
      return Object.assign({}, o, { _s: start, _e: end, _long: days(start, end) > 120 });
    }).filter(Boolean);
  }
  const placeImg = name => https(state.feed && state.feed.places && state.feed.places[name]);

  // ---------- 찜 ----------
  function isSaved(id) { return !!state.saved[id]; }
  function toggleSave(f) {
    if (isSaved(f.id)) { delete state.saved[f.id]; toast("찜을 취소했어요"); }
    else {
      const keep = {}; ["id", "title", "addr", "start", "end", "image", "tel", "homepage", "place", "overview", "fee", "playtime", "mapx", "mapy"].forEach(k => (keep[k] = f[k] || ""));
      state.saved[f.id] = keep; track("찜"); toast("찜했어요! 알림을 받으려면 캘린더에도 추가해 보세요");
    }
    store.set("saved", state.saved); updateSavedBadge();
  }
  function savedList() {
    const t = today();
    return Object.values(state.saved).map(o => Object.assign({}, o, { _s: parseDate(o.start), _e: parseDate(o.end) || parseDate(o.start) }))
      .filter(o => o._s && o._e >= t).sort((a, b) => a._s - b._s);
  }
  function updateSavedBadge() {
    const n = savedList().length; const b = $("#savedCount");
    b.hidden = n === 0; b.textContent = n;
  }

  // ---------- 화면 ----------
  function sec(title, sub, cnt) {
    return `<div class="sec"><span class="bar"></span><div><h2>${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ""}</div>${cnt ? `<span class="cnt">${esc(cnt)}</span>` : ""}</div>`;
  }
  function thumb(url, emoji) {
    return url ? `<div class="thumb" style="background-image:url('${esc(url)}')"></div>` : `<div class="thumb">${emoji || "🏞️"}</div>`;
  }
  function placeCard(p, badge, i) {
    return `<div class="card" data-place="${i}">
      ${thumb(placeImg(p.name), "🏞️")}
      <div class="cbody"><span class="chip">${ICON.cal} ${esc(badge)}</span>
        <div class="ctitle">${esc(p.name)}</div>
        <div class="cloc">${ICON.pin}${esc(p.region)}</div>
        <div class="cdesc">${esc(p.desc)}</div></div>
      <span class="chev">›</span></div>`;
  }
  function dday(f) {
    const t = today(); const d = days(t, f._s);
    if (d > 0) return { text: `D-${d}`, cls: d <= 7 ? "red" : "" };
    if (f._e >= t) return { text: "진행 중", cls: "green" };
    return { text: "종료", cls: "" };
  }
  function festCard(f) {
    const dd = dday(f);
    const period = f._long ? "상설" : `${md(f._s)} ~ ${md(f._e)}`;
    return `<div class="card" data-fest="${esc(f.id)}">
      ${thumb(https(f.image), "🎉")}
      <div class="cbody"><span class="chip ${dd.cls}">${esc(dd.text)}</span> <span class="chip">${esc(period)}</span>
        <div class="ctitle">${esc(f.title)}</div>
        <div class="cloc">${ICON.pin}${esc((f.addr || "").split(" ").slice(0, 2).join(" "))}</div></div>
      <button class="heart ${isSaved(f.id) ? "on" : ""}" data-heart="${esc(f.id)}" aria-label="찜">${ICON.heart}</button></div>`;
  }

  let placeIndex = [];
  let festIndex = {};

  function render() {
    document.querySelectorAll(".tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === state.tab));
    const list = $("#list");
    placeIndex = [];
    if (!state.places) { list.innerHTML = '<div class="loading">불러오는 중…</div>'; return; }
    if (state.tab === "month") list.innerHTML = renderMonth();
    else if (state.tab === "season") list.innerHTML = renderSeason();
    else list.innerHTML = renderFest();
    bindList();
  }
  function addPlaces(arr, badge) {
    return (arr || []).map(p => { placeIndex.push({ p, badge }); return placeCard(p, badge, placeIndex.length - 1); }).join("");
  }
  function renderMonth() {
    const m = new Date().getMonth() + 1, next = m === 12 ? 1 : m + 1;
    return sec(`${m}월에 가볼 만한 곳`, "지금 가장 예쁜 명소들이에요 · 누르면 자세히 볼 수 있어요") + addPlaces(state.places.months[m], `${m}월`) +
      sec(`다음 달(${next}월) 미리 보기`, "미리 계획해 보세요") + addPlaces(state.places.months[next], `${next}월`);
  }
  function renderSeason() {
    const cur = seasonOf(new Date().getMonth() + 1);
    const order = [cur].concat(SEASONS.filter(s => s !== cur));
    return order.map((s, i) => sec(i === 0 ? `지금은 ${s.label} · 추천 여행지` : `${s.label} 여행지`, s.months.map(x => x + "월").join("·")) +
      addPlaces(state.places.seasons[s.key], s.label)).join("");
  }
  function renderFest() {
    let h = "";
    const t = today();
    const soon = savedList().filter(f => days(t, f._s) <= 3);
    if (soon.length) {
      h += `<div class="notice">🔔 ${soon.map(f => { const d = days(t, f._s); return `<b>${esc(f.title)}</b> ${d > 0 ? `${d}일 뒤 시작` : "진행 중"}`; }).join("<br>🔔 ")}</div>`;
    }
    const upd = state.feed && state.feed.updated ? ` · ${esc(state.feed.updated)}` : "";
    h += `<div class="info"><b>전국 축제·행사</b><br>관광정보 출처 : 한국관광공사${upd}<br>❤️ 찜하면 시작 3일 전부터 이 화면 맨 위에 표시돼요<br>📅 알림을 받으려면 상세에서 ‘캘린더에 추가’를 눌러 주세요</div>`;
    h += `<div class="filter"><label class="search">${ICON.search}<input id="q" type="search" placeholder="축제 이름·지역 검색" value="${esc(state.query)}" enterkeyhint="search">${state.query ? '<button class="x" id="qx" aria-label="지우기">✕</button>' : ""}</label>
          <button class="regbtn" id="btnRegion">${ICON.pin}${esc(regionLabel())}</button></div>`;
    if (!state.feed) return h + (state.feedError ? '<div class="empty">행사 정보를 불러오지 못했어요.<br>인터넷 연결을 확인해 주세요.</div>' : '<div class="loading">전국 행사 불러오는 중…</div>');
    const q = state.query.trim().toLowerCase();
    const limit = new Date(t); limit.setDate(limit.getDate() + 60);
    const all = festivals().filter(f => f._e >= t && f._s <= limit).sort((a, b) => a._s - b._s || a.title.localeCompare(b.title));
    festIndex = {}; all.forEach(f => (festIndex[f.id] = f));
    const list = all.filter(f => regionMatch(f.addr)).filter(f => !q || [f.title, f.addr, f.place].some(x => (x || "").toLowerCase().includes(q)));
    const regular = list.filter(f => !f._long), perm = list.filter(f => f._long);
    const wk = new Date(t); wk.setDate(wk.getDate() + 7);
    const ongoing = regular.filter(f => f._s <= t), week = regular.filter(f => f._s > t && f._s <= wk), later = regular.filter(f => f._s > wk);
    if (ongoing.length) h += sec("지금 진행 중", "", `${ongoing.length}개`) + ongoing.map(festCard).join("");
    if (week.length) h += sec("이번 주 시작", "", `${week.length}개`) + week.map(festCard).join("");
    if (later.length) h += sec("곧 열려요", "60일 안에 시작해요", `${later.length}개`) + later.map(festCard).join("");
    if (perm.length) h += sec("상설 공연·전시", "언제 가도 볼 수 있어요", `${perm.length}개`) + perm.map(festCard).join("");
    if (!list.length) h += `<div class="empty">${q ? `'${esc(state.query)}' 검색 결과가 없어요` : "선택한 지역에 예정된 행사가 없어요"}<br>다른 단어나 지역으로 찾아보세요</div>`;
    return h;
  }

  function bindList() {
    const list = $("#list");
    list.onclick = e => {
      const heart = e.target.closest("[data-heart]");
      if (heart) {
        e.stopPropagation();
        const f = festIndex[heart.dataset.heart] || state.saved[heart.dataset.heart];
        if (f) { toggleSave(f); heart.classList.toggle("on", isSaved(f.id)); }
        return;
      }
      const pc = e.target.closest("[data-place]");
      if (pc) { const x = placeIndex[+pc.dataset.place]; openPlace(x.p, x.badge); return; }
      const fc = e.target.closest("[data-fest]");
      if (fc) { const f = festIndex[fc.dataset.fest] || savedAsFest(fc.dataset.fest); if (f) openFest(f); }
    };
    const q = $("#q");
    if (q) {
      let timer;
      q.oninput = () => { clearTimeout(timer); timer = setTimeout(() => { state.query = q.value; const pos = q.selectionStart; render(); const nq = $("#q"); nq.focus(); try { nq.setSelectionRange(pos, pos); } catch (e) { } }, 350); };
      const qx = $("#qx"); if (qx) qx.onclick = e => { e.preventDefault(); state.query = ""; render(); };
      $("#btnRegion").onclick = openRegions;
    }
  }
  function savedAsFest(id) {
    const o = state.saved[id]; if (!o) return null;
    const s = parseDate(o.start), e = parseDate(o.end) || s;
    return Object.assign({}, o, { _s: s, _e: e, _long: days(s, e) > 120 });
  }

  // ---------- 시트 ----------
  function openSheet(html, center) {
    const sh = $("#sheet");
    sh.classList.toggle("center", !!center);
    $(".sheet-body", sh).innerHTML = html;
    $(".sheet-body", sh).scrollTop = 0;
    sh.hidden = false;
    document.body.style.overflow = "hidden";
    $(".sheet-bg", sh).onclick = closeSheet;
    sh.querySelectorAll("[data-close]").forEach(b => (b.onclick = closeSheet));
    history.pushState({ sheet: 1 }, "");
    return $(".sheet-body", sh);
  }
  function closeSheet(fromPop) {
    const sh = $("#sheet");
    if (sh.hidden) return;
    sh.hidden = true; document.body.style.overflow = "";
    if (fromPop !== true && history.state && history.state.sheet) history.back();
  }
  window.addEventListener("popstate", () => closeSheet(true));

  function row(k, v) { return v ? `<div class="d-row"><span class="k">${k}</span><span>${esc(v)}</span></div>` : ""; }

  function openPlace(p, badge) {
    const img = placeImg(p.name);
    const body = openSheet(`
      <div class="d-img" style="${img ? `background-image:url('${esc(img)}')` : ""}"><button class="d-close" data-close>✕</button></div>
      <div class="d-pad"><span class="chip">${ICON.cal} ${esc(badge)}</span>
        <div class="d-title">${esc(p.name)}</div>
        ${row("지역", p.region)}
        <div class="d-text">${esc(p.desc)}</div></div>
      <div class="btns">
        <a class="btn primary wide" href="${mapUrl(p.region + " " + (p.kw || p.name))}" target="_blank" rel="noopener">📍 지도에서 보기</a>
        <a class="btn" href="https://search.naver.com/search.naver?query=${encodeURIComponent(p.kw || p.name)}" target="_blank" rel="noopener">🔎 검색</a>
        <a class="btn" href="https://search.naver.com/search.naver?where=image&query=${encodeURIComponent(p.kw || p.name)}" target="_blank" rel="noopener">🖼️ 사진</a>
        <button class="btn" id="dShare">${ICON.share} 공유</button>
      </div>`);
    $("#dShare", body).onclick = () => share(`[떠나요 오늘!] ${p.name}`, `${p.region} · ${p.desc}`);
  }

  function openFest(f) {
    const dd = dday(f);
    const period = f._long ? `${mdKo(f._s)} ~ ${mdKo(f._e)} (상설)` : `${mdKo(f._s)} ~ ${mdKo(f._e)}`;
    const body = openSheet(`
      <div class="d-img" style="${f.image ? `background-image:url('${esc(https(f.image))}')` : ""}"><button class="d-close" data-close>✕</button></div>
      <div class="d-pad"><span class="chip ${dd.cls}">${esc(dd.text)}</span>
        <div class="d-title">${esc(f.title)}</div>
        ${row("기간", period)}${row("시간", stripTags(f.playtime))}${row("장소", f.place)}${row("주소", f.addr)}${row("요금", stripTags(f.fee))}${row("문의", stripTags(f.tel))}
        ${f.overview ? `<div class="d-text">${esc(stripTags(f.overview))}</div>` : ""}</div>
      <div class="btns">
        <button class="btn wide ${isSaved(f.id) ? "saved" : "primary"}" id="dSave">${isSaved(f.id) ? "❤️ 찜 해제" : "🤍 찜하기"}</button>
        <a class="btn" href="${mapUrl(f.place || f.addr || f.title)}" target="_blank" rel="noopener">📍 지도</a>
        ${f.homepage ? `<a class="btn" href="${esc(homepage(f.homepage))}" target="_blank" rel="noopener">🌐 홈페이지</a>` : `<a class="btn" href="https://search.naver.com/search.naver?query=${encodeURIComponent(f.title)}" target="_blank" rel="noopener">🔎 검색</a>`}
        <button class="btn" id="dShare">${ICON.share} 공유</button>
        <button class="btn wide" id="dCal">📅 내 캘린더에 일정 추가</button>
      </div>`);
    $("#dSave", body).onclick = () => {
      toggleSave(f);
      const on = isSaved(f.id), b = $("#dSave", body);
      b.className = "btn wide " + (on ? "saved" : "primary"); b.textContent = on ? "❤️ 찜 해제" : "🤍 찜하기";
      render();
    };
    $("#dShare", body).onclick = () => share(`[떠나요 오늘!] ${f.title}`, `${period}\n${f.addr || ""}`);
    $("#dCal", body).onclick = () => addCalendar(f);
  }
  function homepage(h) {
    const m = String(h).match(/href=["']([^"']+)/i);
    const u = m ? m[1] : stripTags(h);
    return /^https?:\/\//.test(u) ? u : "https://" + u.replace(/^\/+/, "");
  }

  async function share(title, text) {
    track("공유");
    const url = location.origin + location.pathname;
    const all = `${title}\n${text}\n\n축제 정보 더 보기 👉 ${url}`;
    if (navigator.share) { try { await navigator.share({ title, text: `${title}\n${text}`, url }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(all); toast("복사했어요! 친구에게 붙여넣어 보내 주세요"); }
    catch (e) { toast("공유를 지원하지 않는 브라우저예요"); }
  }

  function icsText(f) {
    const end = new Date(f._e); end.setDate(end.getDate() + 1);
    const escIcs = s => String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//tteonayo//KO", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
      `UID:${f.id}@tteonayo`, `DTSTAMP:${ymd(new Date())}T000000Z`,
      `DTSTART;VALUE=DATE:${ymd(f._s)}`, `DTEND;VALUE=DATE:${ymd(end)}`,
      `SUMMARY:${escIcs(f.title)}`, `LOCATION:${escIcs(f.place || f.addr)}`,
      `DESCRIPTION:${escIcs("떠나요 오늘!에서 찾은 축제")}`,
      "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", `DESCRIPTION:${escIcs(f.title + " 내일 시작해요!")}`, "END:VALARM",
      "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  }
  function googleCalUrl(f) {
    const end = new Date(f._e); end.setDate(end.getDate() + 1);
    return "https://calendar.google.com/calendar/render?action=TEMPLATE" +
      "&text=" + encodeURIComponent(f.title) +
      "&dates=" + ymd(f._s) + "/" + ymd(end) +
      "&location=" + encodeURIComponent(f.place || f.addr || "") +
      "&details=" + encodeURIComponent("떠나요 오늘!에서 찾은 축제");
  }
  /** 아이폰: 기본 캘린더에 바로 추가 / 그 외: 파일로 받아 캘린더로 열기 */
  function appleCal(f) {
    const ics = icsText(f);
    if (isIOS) {
      // Safari가 '캘린더에 추가' 화면을 바로 띄워 줌
      location.href = "data:text/calendar;charset=utf-8," + encodeURIComponent(ics);
      return;
    }
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `${f.title.replace(/[\\/:*?"<>|]/g, "")}.ics`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast("받은 파일을 열면 캘린더에 추가돼요");
  }
  function addCalendar(f) {
    track("캘린더-열기");
    const body = openSheet(`
      <div class="how"><h3>📅 어느 캘린더에 넣을까요?</h3>
      <p>${esc(f.title)} · ${mdKo(f._s)} ~ ${mdKo(f._e)}<br>하루 전 알림도 같이 넣어 드려요.</p></div>
      <div class="btns" style="padding-bottom:8px">
        <button class="btn primary wide" id="calApple">${isIOS ? "🍎 아이폰 캘린더" : "📁 캘린더 파일(.ics) 받기"}</button>
        <a class="btn wide" id="calGoogle" href="${googleCalUrl(f)}" target="_blank" rel="noopener">🗓️ 구글 캘린더</a>
      </div>
      <button class="how-close" data-close>닫기</button>`, true);
    $("#calApple", body).onclick = () => { closeSheet(); setTimeout(() => appleCal(f), 60); };
    $("#calGoogle", body).addEventListener("click", () => setTimeout(closeSheet, 300));
  }

  // ---------- 지역 선택 (앱과 같은 모양) ----------
  function openRegions() {
    const sel = new Set(state.regions);
    const t = today(); const limit = new Date(t); limit.setDate(limit.getDate() + 60);
    const counts = {};
    festivals().filter(f => f._e >= t && f._s <= limit).forEach(f => { const r = regionOf(f.addr); if (r) counts[r] = (counts[r] || 0) + 1; });
    const body = openSheet(`
      <div class="rg-head">${ICON.pin}<span class="vl"></span><b>어느 지역 축제를 볼까요?</b></div>
      <div class="rg-list">${REGIONS.map(r => `<button class="rg-item ${sel.has(r) ? "on" : ""}" data-r="${r}"><span class="box">${sel.has(r) ? "✓" : ""}</span>${r}<span class="n">${counts[r] ? counts[r] + "개" : ""}</span></button>`).join("")}</div>
      <div class="rg-foot"><button id="rgAll">전국 보기</button><button data-close>취소</button><button class="apply" id="rgApply">적용</button></div>`, true);
    body.querySelectorAll("[data-r]").forEach(b => (b.onclick = () => {
      const r = b.dataset.r; sel.has(r) ? sel.delete(r) : sel.add(r);
      b.classList.toggle("on", sel.has(r)); $(".box", b).textContent = sel.has(r) ? "✓" : "";
    }));
    const done = s => { state.regions = s; store.set("regions", [...s]); closeSheet(); render(); toast(`지역: ${regionLabel()}`); };
    $("#rgAll", body).onclick = () => done(new Set());
    $("#rgApply", body).onclick = () => done(sel);
  }

  // ---------- 찜 목록 ----------
  function openSaved() {
    const list = savedList();
    const t = today();
    const body = openSheet(`
      <div class="d-pad"><div class="d-title">❤️ 찜한 행사</div>
      <p style="margin:0 0 10px;color:#6B7385;font-size:14px">이 기기에 저장돼요 · 시작 3일 전부터 '전국 행사' 맨 위에 표시돼요</p></div>
      <div style="padding:0 16px">${list.length ? list.map(f => { f._long = days(f._s, f._e) > 120; return festCard(f); }).join("") : '<div class="empty">아직 찜한 행사가 없어요.<br>전국 행사에서 🤍를 눌러 보세요!</div>'}</div>
      <div class="btns"><button class="btn wide" data-close>닫기</button></div>`);
    body.onclick = e => {
      const heart = e.target.closest("[data-heart]");
      if (heart) { e.stopPropagation(); const f = state.saved[heart.dataset.heart]; if (f) { toggleSave(f); heart.closest(".card").remove(); render(); } return; }
      const fc = e.target.closest("[data-fest]");
      if (fc) { const f = savedAsFest(fc.dataset.fest); if (f) { closeSheet(); setTimeout(() => openFest(f), 50); } }
    };
    void t;
  }

  // ---------- 정보 ----------
  function openAbout() {
    openSheet(`
      <div class="how"><h3>떠나요 오늘! 웹 버전</h3>
      <p>이번 달 가볼 만한 곳과 전국 축제를 한눈에 보여드려요.</p>
      <div class="step"><span class="no">📱</span><div>안드로이드는 <b>원스토어 앱</b>이 더 편해요.<br>찜한 축제를 <b>푸시 알림</b>으로 알려드려요.<br><a href="${STORE_URL}" target="_blank" rel="noopener">원스토어에서 받기 →</a></div></div>
      <div class="step"><span class="no">🍎</span><div>아이폰은 이 웹 버전을 <b>홈 화면에 추가</b>해서 앱처럼 써 주세요.<br><a href="#" id="aboutHow">추가하는 방법 보기 →</a></div></div>
      <div class="step"><span class="no">💻</span><div>컴퓨터는 Chrome·Edge에서 <b>앱으로 설치</b>할 수 있어요.<br><a href="#" id="aboutPc">설치하는 방법 보기 →</a></div></div>
      <div class="step"><span class="no">ℹ️</span><div>관광정보 출처 : 한국관광공사<br>찜 목록은 이 기기에만 저장돼요.</div></div>
      </div><button class="how-close" data-close>닫기</button>`, true);
    $("#aboutHow").onclick = e => { e.preventDefault(); closeSheet(); setTimeout(openHow, 50); };
    $("#aboutPc").onclick = e => { e.preventDefault(); closeSheet(); setTimeout(openPcHow, 50); };
  }

  // ---------- 홈 화면에 추가 안내 ----------
  const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  let deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferredPrompt = e; });

  function openHow() {
    track("홈화면추가-방법보기");
    if (deferredPrompt) { deferredPrompt.prompt(); deferredPrompt = null; return; }
    const ios = isIOS || (!isAndroid && !isDesktop);
    if (isDesktop) { openPcHow(); return; }
    openMobileHow(ios);
  }
  function openPcHow() {
      openSheet(`
      <div class="how"><h3>컴퓨터에 설치하기</h3>
      <p>한 번만 해 두면 바탕화면 아이콘으로 앱처럼 열 수 있어요.</p>
      <div class="step"><span class="no">1</span><div><b>Chrome</b> 또는 <b>Edge</b>에서 이 페이지를 열어요</div></div>
      <div class="step"><span class="no">2</span><div>주소창 오른쪽 끝의 <b>설치 아이콘</b>(모니터 모양 ⊕)을 눌러요<br><span style="color:#6B7385;font-size:13.5px">안 보이면 오른쪽 위 ⋮ 메뉴 → '저장 및 공유' → <b>'페이지를 앱으로 설치'</b></span></div></div>
      <div class="step"><span class="no">3</span><div><b>설치</b>를 누르면 끝! 시작 메뉴와 바탕화면에서 열 수 있어요</div></div>
      <div class="step"><span class="no">💡</span><div>휴대폰에서도 쓰려면 안드로이드는 <a href="${STORE_URL}" target="_blank" rel="noopener">원스토어 앱</a>, 아이폰은 이 웹페이지를 홈 화면에 추가하세요.</div></div>
      </div><button class="how-close" data-close>알겠어요</button>`, true);
  }
  function openMobileHow(ios) {
    openSheet(`
      <div class="how"><h3>홈 화면에 추가하기</h3>
      <p>한 번만 해 두면 앱처럼 아이콘을 눌러 바로 열 수 있어요.</p>
      ${ios ? `
      <div class="step"><span class="no">1</span><div><b>Safari</b>에서 이 페이지를 열어요<br><span style="color:#6B7385;font-size:13.5px">(카카오톡·인스타 안이라면 ⋯ → Safari로 열기)</span></div></div>
      <div class="step"><span class="no">2</span><div>아래쪽 <b>공유 버튼</b> <span class="sh">${ICON.share}</span> 을 눌러요</div></div>
      <div class="step"><span class="no">3</span><div><b>'홈 화면에 추가'</b>를 누르고 <b>추가</b>를 눌러요</div></div>` : `
      <div class="step"><span class="no">1</span><div><b>Chrome</b> 오른쪽 위 <b>⋮</b> 메뉴를 눌러요</div></div>
      <div class="step"><span class="no">2</span><div><b>'홈 화면에 추가'</b> 또는 <b>'앱 설치'</b>를 눌러요</div></div>
      <div class="step"><span class="no">💡</span><div>안드로이드는 <a href="${STORE_URL}" target="_blank" rel="noopener">원스토어 앱</a>이 알림까지 돼서 더 편해요!</div></div>`}
      </div><button class="how-close" data-close>알겠어요</button>`, true);
  }
  function setupInstallBar() {
    const bar = $("#installBar");
    if (standalone || store.get("ibHide", "") === new Date().toDateString()) return;
    if (isAndroid) {
      $(".ib-text", bar).innerHTML = "<b>원스토어 앱</b>으로 받으면<br>찜한 축제 알림도 받아요";
      $("#ibHow", bar).textContent = "앱 받기";
      $("#ibHow", bar).onclick = () => { track("원스토어-이동"); window.open(STORE_URL, "_blank"); };
    } else if (isDesktop) {
      $(".ib-text", bar).innerHTML = "<b>컴퓨터에 설치</b>하면<br>바탕화면에서 바로 열 수 있어요";
      $("#ibHow", bar).textContent = "설치하기";
      $("#ibHow", bar).onclick = () => { track("PC-설치"); openHow(); };
    } else {
      $("#ibHow", bar).onclick = openHow;
    }
    $("#ibClose", bar).onclick = () => { bar.hidden = true; store.set("ibHide", new Date().toDateString()); };
    setTimeout(() => (bar.hidden = false), 1800);
  }

  // ---------- 계절 배경 + 눈 ----------
  function setupHeader() {
    const s = seasonOf(new Date().getMonth() + 1);
    $("#header").style.backgroundImage = `url(header_${s.key}.jpg)`;
    $("#splash").style.backgroundImage = `url(header_${s.key}.jpg)`;
    document.querySelector('meta[name="theme-color"]').content = { spring: "#E58BA8", summer: "#2E9BD6", fall: "#C8692E", winter: "#1E3E86" }[s.key];
    if (s.key === "winter") snow($("#snow"));
  }
  function snow(cv) {
    const ctx = cv.getContext("2d");
    let W = 0, H = 0, flakes = [], dpr = Math.min(window.devicePixelRatio || 1, 2), last = 0, t = 0;
    const mk = top => ({ x: Math.random() * W, y: top ? -Math.random() * 20 : Math.random() * H, r: (1.2 + Math.random() * 2.4) * dpr,
      v: (14 + Math.random() * 26) * dpr, dr: (6 + Math.random() * 14) * dpr, ph: Math.random() * 6.28, a: .55 + Math.random() * .45 });
    function size() {
      W = cv.width = cv.clientWidth * dpr; H = cv.height = cv.clientHeight * dpr;
      const n = Math.max(25, Math.min(90, Math.round(W * H / (dpr * dpr) / 900)));
      flakes = Array.from({ length: n }, () => mk(false));
    }
    function frame(now) {
      const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now; t += dt;
      ctx.clearRect(0, 0, W, H);
      for (const f of flakes) {
        f.y += f.v * dt;
        if (f.y - f.r > H) Object.assign(f, mk(true));
        ctx.globalAlpha = f.a; ctx.beginPath();
        ctx.arc(f.x + Math.sin(t * .8 + f.ph) * f.dr, f.y, f.r, 0, 6.283); ctx.fillStyle = "#fff"; ctx.fill();
      }
      requestAnimationFrame(frame);
    }
    size(); window.addEventListener("resize", size); requestAnimationFrame(frame);
  }

  // ---------- 시작 ----------
  function hideSplash() {
    const sp = $("#splash");
    if (sessionStorage.getItem("splashShown")) { sp.remove(); return; }
    try { sessionStorage.setItem("splashShown", "1"); } catch (e) { }
    setTimeout(() => { sp.classList.add("hide"); setTimeout(() => sp.remove(), 400); }, 1500);
  }

  document.querySelectorAll(".tabs button").forEach(b => (b.onclick = () => {
    state.tab = b.dataset.tab; store.set("tab", state.tab); render(); window.scrollTo({ top: 0 });
  }));
  $("#btnSaved").onclick = openSaved;
  $("#btnInfo").onclick = openAbout;
  $("#footInstall").onclick = e => { e.preventDefault(); openHow(); };

  setupHeader();
  hideSplash();
  render();
  updateSavedBadge();
  setupInstallBar();
  loadPlaces().then(render);
  loadFeed().then(() => { render(); updateSavedBadge(); });

  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("sw.js").catch(() => { });
  }
})();
