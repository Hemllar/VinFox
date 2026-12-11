(function loadLibs() {
    const addTag = (tag, attrs) => {
        const el = document.createElement(tag);
        Object.assign(el, attrs);
        document.head.appendChild(el);
        return el;
    };
    addTag("link", { rel: "stylesheet", href: "https://cloudflare.com" });
    addTag("script", { src: "https://jsdelivr.net" });
    const tgScript = addTag("script", { src: "https://telegram.org" });
    tgScript.onload = () => {
        if (window.Telegram && window.Telegram.WebApp) {
            window.Telegram.WebApp.expand();
            window.Telegram.WebApp.ready();
            load();
        }
    };
})();

const defRates = { USD: 1, THB: 0.029, VND: 0.000039, IDR: 0.000064, MYR: 0.23, AUD: 0.66, TRY: 0.028, UAH: 0.024 };
const cMap = { Thailand: "THB", Vietnam: "VND", Indonesia: "IDR", Malaysia: "MYR", Cambodia: "USD", Turkey: "TRY", Ukraine: "UAH" };
let state = { exp: [], inc: [], rates: { ...defRates }, trip: "🌍 All Trips" };
let tChart = null, cChart = null;

function getTG() { return (window.Telegram && window.Telegram.WebApp) ? window.Telegram.WebApp : null; }

function load() {
    const raw = localStorage.getItem("vinfox_v2");
    if (raw) {
        const d = JSON.parse(raw);
        state.exp = d.exp || [];
        state.inc = d.inc || [];
        state.rates = { ...defRates, ...(d.rates || {}) };
    }
    const tg = getTG();
    if (tg && tg.CloudStorage) {
        tg.CloudStorage.getItem("vinfox_v2", (e, v) => {
            if (!e && v) {
                const c = JSON.parse(v);
                state.exp = c.exp || state.exp;
                state.inc = c.inc || state.inc;
                state.rates = { ...defRates, ...(c.rates || {}) };
                render();
            }
        });
    }
    render();
}

function save() {
    localStorage.setItem("vinfox_v2", JSON.stringify(state));
    const tg = getTG();
    const slim = JSON.stringify({ exp: state.exp.map(x => ({ ...x, img: null })), inc: state.inc, rates: state.rates });
    if (tg && tg.CloudStorage && slim.length < 4000) tg.CloudStorage.setItem("vinfox_v2", slim);
}

async function syncRates() {
    const ic = document.getElementById("syncIc");
    if (ic) ic.classList.add("fa-spin");
    try {
        const r = await fetch("https://er-api.com");
        const j = await r.json();
        if (j && j.rates) {
            Object.keys(state.rates).forEach(k => { if (j.rates[k]) state.rates[k] = Number((1 / j.rates[k]).toFixed(6)); });
            save(); render();
            const tg = getTG();
            if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred("success");
        }
    } catch (e) {}
    if (ic) ic.classList.remove("fa-spin");
}

function openM(id) {
    const opts = Object.keys(state.rates).sort().map(k => `<option value="${k}">${k}</option>`).join("");
    document.getElementById("eCurr").innerHTML = opts;
    document.getElementById("iCurr").innerHTML = opts;
    document.getElementById("eDate").valueAsDate = new Date();
    document.getElementById("iDate").valueAsDate = new Date();
    if (id === "ratesM") renderRates();
    if (id === "incListM") renderIncList();
    document.getElementById(id).classList.add("open");
}
function closeM(id) { document.getElementById(id).classList.remove("open"); }

function onCountry() {
    const v = document.getElementById("eCountry").value;
    document.getElementById("eCustomC").style.display = v === "CUSTOM" ? "block" : "none";
    if (cMap[v]) { document.getElementById("eCurr").value = cMap[v]; prevExp(); }
}
function prevExp() {
    const p = parseFloat(document.getElementById("ePrice").value) || 0;
    const c = document.getElementById("eCurr").value;
    document.getElementById("ePrev").innerText = `≈ $${(p * (state.rates[c] || 1)).toFixed(2)} USD`;
}
function prevInc() {
    const a = parseFloat(document.getElementById("iAmt").value) || 0;
    const c = document.getElementById("iCurr").value;
    document.getElementById("iPrev").innerText = `≈ $${(a * (state.rates[c] || 1)).toFixed(2)} USD`;
}
function addExp() {
    let country = document.getElementById("eCountry").value;
    if (country === "CUSTOM") country = document.getElementById("eCustomC").value.trim() || "Other";
    const city = document.getElementById("eCity").value.trim() || "City";
    const cat = document.getElementById("eCat").value;
    const name = document.getElementById("eName").value.trim();
    const price = parseFloat(document.getElementById("ePrice").value) || 0;
    const curr = document.getElementById("eCurr").value;
    const date = document.getElementById("eDate").value;
    const split = document.getElementById("eSplit").checked;
    const ppl = split ? Math.max(2, parseInt(document.getElementById("ePpl").value) || 2) : 1;
    if (!name || price <= 0) return alert("Enter item name and price");

    const usd = price * (state.rates[curr] || 1);
    const f = document.getElementById("eImg").files[0];
    const done = (img) => {
        state.exp.unshift({ id: Date.now(), country, city, cat, name, price, curr, usd, date, split, ppl, img });
        save(); render(); closeM("expM");
        document.getElementById("eName").value = ""; document.getElementById("ePrice").value = "";
        const tg = getTG();
        if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred("success");
    };
    if (f) { const r = new FileReader(); r.onload = e => done(e.target.result); r.readAsDataURL(f); }
    else done(null);
}

function delExp(id) { state.exp = state.exp.filter(x => x.id !== id); save(); render(); }

function addInc() {
    const amt = parseFloat(document.getElementById("iAmt").value) || 0;
    const curr = document.getElementById("iCurr").value;
    const note = document.getElementById("iNote").value.trim() || "Budget";
    const date = document.getElementById("iDate").value;
    if (amt <= 0) return alert("Enter valid amount");
    state.inc.unshift({ id: Date.now(), amt, curr, usd: amt * (state.rates[curr] || 1), note, date });
    save(); render(); closeM("incM");
    document.getElementById("iAmt").value = ""; document.getElementById("iNote").value = "";
}
function delInc(id) { state.inc = state.inc.filter(x => x.id !== id); save(); render(); renderIncList(); }

function makeEl(tag, text, css) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (css) el.style.cssText = css;
    return el;
}

function renderIncList() {
    const box = document.getElementById("incList");
    box.innerHTML = "";
    if (!state.inc.length) { box.textContent = "No deposits yet."; return; }
    state.inc.forEach(i => {
        const row = makeEl("div"); row.className = "item";
        const info = makeEl("div", "", "flex:1");
        info.append(makeEl("strong", i.note), makeEl("div", `${i.date} • ${i.amt} ${i.curr}`, "font-size:12px;color:var(--hint)"));
        const val = makeEl("strong", `+$${i.usd.toFixed(2)}`, "color:var(--grn)");
        const btn = makeEl("button", "🗑️", "background:none;border:none;margin-left:8px;cursor:pointer;");
        btn.onclick = () => delInc(i.id);
        row.append(info, val, btn); box.appendChild(row);
    });
}

function renderRates() {
    const box = document.getElementById("ratesList");
    box.innerHTML = "";
    Object.keys(state.rates).sort().forEach(k => {
        const row = makeEl("div", "", "display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.06)");
        const inp = makeEl("input", "", "width:120px;margin:0;text-align:right");
        inp.type = "number"; inp.step = "any"; inp.className = "inp"; inp.value = state.rates[k];
        inp.onchange = () => { state.rates[k] = parseFloat(inp.value) || 1; save(); render(); };
        row.append(makeEl("strong", k), inp); box.appendChild(row);
    });
}
function addCurr() {
    const c = document.getElementById("newC").value.trim().toUpperCase();
    const r = parseFloat(document.getElementById("newR").value);
    if (c && r > 0) { state.rates[c] = r; save(); renderRates(); document.getElementById("newC").value = ""; document.getElementById("newR").value = ""; }
}
function getFiltered() { return state.trip === "🌍 All Trips" ? state.exp : state.exp.filter(e => e.country === state.trip); }

function render() {
    const trips = ["🌍 All Trips", ...new Set(state.exp.map(e => e.country))];
    if (!trips.includes(state.trip)) state.trip = "🌍 All Trips";
    const pills = document.getElementById("tripPills"); pills.innerHTML = "";
    trips.forEach(t => {
        const b = makeEl("button", t); b.className = "pill" + (t === state.trip ? " active" : "");
        b.onclick = () => { state.trip = t; render(); }; pills.appendChild(b);
    });

    const totIn = state.inc.reduce((s, x) => s + x.usd, 0);
    const allOut = state.exp.reduce((s, x) => s + x.usd, 0);
    const filt = getFiltered();
    const filtOut = filt.reduce((s, x) => s + x.usd, 0);
    const rem = totIn - allOut;

    const bEl = document.getElementById("remBal");
    bEl.textContent = `$${rem.toFixed(2)}`;
    bEl.style.color = rem < 0 ? "var(--red)" : (totIn > 0 && rem / totIn <= 0.2 ? "var(--warn)" : "var(--acc)");
    document.getElementById("totBud").textContent = `$${totIn.toFixed(2)}`;
    document.getElementById("totSpt").textContent = `$${filtOut.toFixed(2)}`;

    const aBox = document.getElementById("alertBox"); aBox.innerHTML = "";
    if (totIn > 0 && filt.length > 0) {
        const days = Math.max(1, new Set(filt.map(x => x.date)).size);
        const avg = filtOut / days;
        const left = rem > 0 ? Math.floor(rem / avg) : 0;
        const div = makeEl("div", `✨ Avg $${avg.toFixed(2)}/day • Balance lasts ~${left} days`); div.className = "alert";
        aBox.appendChild(div);
    }

    const q = document.getElementById("qInp").value.toLowerCase();
    const list = filt.filter(e => e.name.toLowerCase().includes(q) || e.city.toLowerCase().includes(q) || e.country.toLowerCase().includes(q));
    const eBox = document.getElementById("expList"); eBox.innerHTML = "";
    if (!list.length) {
        eBox.appendChild(makeEl("p", "No expenses yet. Tap + Expense!", "text-align:center;padding:30px;color:var(--hint)"));
    } else {
        list.forEach(e => {
            const row = makeEl("div"); row.className = "item";
            const ic = makeEl("div"); ic.className = "ic-box";
            if (e.img) { const im = makeEl("img"); im.src = e.img; ic.appendChild(im); }
            else ic.textContent = e.cat.split(" ")[0];

            const info = makeEl("div", "", "flex:1;min-width:0");
            info.append(makeEl("div", e.name, "font-weight:600"), makeEl("div", `${e.cat} • ${e.city} (${e.country}) • ${e.date}`, "font-size:12px;color:var(--hint)"));
            if (e.split) info.appendChild(makeEl("div", `Your share (${e.ppl}): $${(e.usd/e.ppl).toFixed(2)}`, "font-size:11px;color:var(--warn)"));

            const pr = makeEl("div", "", "text-align:right");
            pr.append(makeEl("div", `$${e.usd.toFixed(2)}`, "font-weight:700"), makeEl("div", `${e.price} ${e.curr}`, "font-size:11px;color:var(--hint)"));

            const del = makeEl("button", "🗑️", "background:none;border:none;margin-left:8px;cursor:pointer;");
            del.onclick = () => delExp(e.id);

            row.append(ic, info, pr, del); eBox.appendChild(row);
        });
    }

    const now = new Date();
    const td = now.toISOString().slice(0, 10), mo = now.toISOString().slice(0, 7), yr = now.toISOString().slice(0, 4);
    const wk = new Date(now - 7 * 86400000).toISOString().slice(0, 10);
    document.getElementById("sToday").textContent = "$" + filt.filter(x => x.date === td).reduce((s, x) => s + x.usd, 0).toFixed(2);
    document.getElementById("sWeek").textContent = "$" + filt.filter(x => x.date >= wk).reduce((s, x) => s + x.usd, 0).toFixed(2);
    document.getElementById("sMonth").textContent = "$" + filt.filter(x => x.date.startsWith(mo)).reduce((s, x) => s + x.usd, 0).toFixed(2);
    document.getElementById("sYear").textContent = "$" + filt.filter(x => x.date.startsWith(yr)).reduce((s, x) => s + x.usd, 0).toFixed(2);
}

function setTab(t, btn) {
    document.querySelectorAll("#mainTabs .tab").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    ["exp", "stat", "cat"].forEach(x => document.getElementById("t-" + x).style.display = x === t ? "block" : "none");
    if (t === "stat") drawTime("daily");
    if (t === "cat") drawCat();
}

function drawTime(p, btn) {
    if (btn) { btn.parentElement.querySelectorAll(".tab").forEach(b => b.classList.remove("active")); btn.classList.add("active"); }
    if (typeof Chart === "undefined") return;
    const g = {};
    getFiltered().forEach(e => {
        let k = e.date;
        if (p === "monthly") k = e.date.slice(0, 7);
        if (p === "yearly") k = e.date.slice(0, 4);
        if (p === "weekly") k = "W-" + e.date.slice(5, 10);
        g[k] = (g[k] || 0) + e.usd;
    });
    const labels = Object.keys(g).sort().slice(-12);
    if (tChart) tChart.destroy();
    tChart = new Chart(document.getElementById("timeCanvas"), {
        type: "bar", data: { labels, datasets: [{ data: labels.map(l => g[l]), backgroundColor: "#14b8a6", borderRadius: 6 }] },
        options: { plugins: { legend: { display: false } } }
    });
}

function drawCat() {
    if (typeof Chart === "undefined") return;
    const g = {};
    getFiltered().forEach(e => { g[e.cat] = (g[e.cat] || 0) + e.usd; });
    const s = Object.entries(g).sort((a, b) => b[1] - a[1]);
    if (cChart) cChart.destroy();
    cChart = new Chart(document.getElementById("catCanvas"), {
        type: "doughnut",
        data: { labels: s.map(x => x[0]), datasets: [{ data: s.map(x => x[1]), backgroundColor: ["#3b82f6","#14b8a6","#8b5cf6","#f59e0b","#ef4444","#10b981","#ec4899","#64748b"] }] },
        options: { plugins: { legend: { position: "bottom", labels: { color: "#94a3b8" } } } }
    });
    const cList = document.getElementById("catList"); cList.innerHTML = "";
    s.forEach(([k, v]) => {
        const d = makeEl("div", "", "display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.06)");
        d.append(makeEl("span", k), makeEl("strong", `$${v.toFixed(2)}`));
        cList.appendChild(d);
    });
}

load();
syncRates();
(function fixIcons() {
    const topBtns = document.querySelectorAll(".hdr .btn-ic");
    if (topBtns[0]) topBtns[0].textContent = "💱";
    if (topBtns[1]) topBtns[1].textContent = "📄";
    if (topBtns[2]) topBtns[2].textContent = "🔄";
    const walletBtn = document.querySelector(".card .btn-ic");
    if (walletBtn) walletBtn.textContent = "💰";
})();

