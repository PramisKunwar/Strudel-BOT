(() => {
  const S = { state: "ready", progress: 0, message: "" };
  let run = 0, paused = false, expected = "", view, cfg, total = 1;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const findView = () => {
    const el = document.querySelector(".cm-content");
    return window.strudelMirror?.editor || el?.cmTile?.root?.view || el?.cmView?.view || el?.cmView?.rootView?.view;
  };
  async function wait(ms, id) {
    await sleep(ms);
    while (paused && id === run) await sleep(200);
    if (id !== run) throw "stopped";
  }
  async function edit(from, to, insert, ms, id) {
    await wait(ms, id);
    if (view.dom && !view.dom.isConnected) view = findView() || view;
    if (view.state.doc.toString() !== expected) {
      paused = true; S.state = "paused"; S.message = "Editor changed. Resume will overwrite your edit.";
      await wait(0, id);
    }
    view.dispatch({ changes: { from, to, insert }, selection: { anchor: from + insert.length },
      scrollIntoView: true, userEvent: insert ? "input.type" : "delete.backward" });
    expected = view.state.doc.toString();
  }
  const delay = () => (12000 / cfg.wpm) * (0.5 + Math.random());
  const NEAR = { a:"qwsz",b:"vghn",c:"xdfv",d:"serfcx",e:"wsdr",f:"drtgvc",g:"ftyhbv",h:"gyujnb",i:"ujko",j:"huikmn",k:"jiolm",l:"kop",m:"njk",n:"bhjm",o:"iklp",p:"ol",q:"wa",r:"edft",s:"awedxz",t:"rfgy",u:"yhji",v:"cfgb",w:"qase",x:"zsdc",y:"tghu",z:"asx",0:"9",1:"2",2:"13",3:"24",4:"35",5:"46",6:"57",7:"68",8:"79",9:"80", "(":"9", ")":"0", "[":"]", "]":"[", '"':"'", ".":",", ",":".", "=":"-" };
  const pick = (s) => s[Math.floor(Math.random() * s.length)];
  const rand = (a, b) => a + Math.random() * (b - a);
  const FAST = /^(th|in|er|an|on|re|at|en|es|or|te|st|nt|ou|le)$/i;
  const key = (k, code) => view.contentDOM.dispatchEvent(new KeyboardEvent("keydown", { key: k, code, ctrlKey: true, bubbles: true, cancelable: true }));
  const play = () => window.strudelMirror?.evaluate ? window.strudelMirror.evaluate() : key("Enter", "Enter");
  const halt = () => window.strudelMirror?.stop ? window.strudelMirror.stop() : key(".", "Period");

  async function type(pos, text, id, playOnNewline = false) {
    const chars = [...text];
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i], near = NEAR[ch.toLowerCase()];
      if (near && Math.random() < cfg.mistakes) {
        let k = pick(near);
        if (ch !== ch.toLowerCase()) k = k.toUpperCase();
        const extra = Math.random() < 0.2 ? chars.slice(i + 1, i + 3).filter((x) => x !== "\n") : [];
        let end = pos;
        for (const w of [k, ...extra]) { await edit(end, end, w, delay(), id); end += w.length; }
        await wait(rand(250, 700), id);
        while (end > pos) { const n = [...view.state.sliceDoc(pos, end)].at(-1).length; await edit(end - n, end, "", 160, id); end -= n; }
      }
      const speed = FAST.test((chars[i - 1] || "") + ch) ? 0.75 : /[A-Z]/.test(ch) ? 1.15 : 1;
      await edit(pos, pos, ch, delay() * speed + (ch === "\n" ? 450 : ",.(".includes(ch) ? 120 : 0), id);
      pos += ch.length;

      if (ch === "\n" && playOnNewline) {
        await wait(rand(300, 800), id);
        play();
        S.state = "playing";
        S.message = "Playing line...";
        await wait(rand(2000, 3000), id);
        S.state = "typing";
        S.message = "";
      }
    }
  }
  function balanced(code) {
    const stack = [];
    const bare = code.replace(/(["'`])(?:\\.|(?!\1)[^\\])*\1|\/\/.*|\/\*[\s\S]*?\*\//g, "");
    for (const c of bare) {
      if ("([{".includes(c)) stack.push(c);
      else if (")]}".includes(c) && stack.pop() !== "([{"[")]}".indexOf(c)]) return false;
      else if ("\"'`".includes(c)) return false;
    }
    return !stack.length;
  }
  function choose(code, list) {
    const out = [];
    for (const r of list) {
      if (typeof r?.find !== "string" || !r.find || typeof r.draft !== "string" || r.draft === r.find) continue;
      const i = r.local ? r.i : code.indexOf(r.find), end = i + r.find.length;
      if (i < 0 || (!r.local && code.indexOf(r.find, i + 1) >= 0)) continue;
      if (out.some((o) => i < o.i + o.find.length && end > o.i)) continue;
      if (!balanced(code.slice(0, i) + r.draft + code.slice(end))) continue;
      out.push({ ...r, i });
    }
    return out;
  }
  function typos(code) {
    const words = [...code.matchAll(/[a-z]{4,}/g)].map((m) => m[0]).filter((w) => code.indexOf(w) === code.lastIndexOf(w) && w[1] !== w[2]);
    words.sort(() => Math.random() - 0.5);
    const slips = [
      (w) => w[0] + w[2] + w[1] + w.slice(3),
      (w) => w.slice(0, 2) + w[3] + w[2] + w.slice(4),
      (w) => w.slice(0, 2) + w[1] + w.slice(2),
      (w) => w.slice(0, 2) + w.slice(3),
    ];
    return words.slice(0, Math.max(2, Math.round(words.length * cfg.mistakes * 3)))
      .map((w) => ({ find: w, draft: pick(slips)(w), typo: true }));
  }
  function rethinks(code) {
    const out = [];
    let start = 0;
    for (const line of code.split("\n")) {
      const found = line.trimStart().startsWith("//") ? [] : [...line.matchAll(/\b[a-g][#b]?[1-6]\b|(?<![\w#.])\d+(\.\d+)?(?![\w.])/g)];
      if (found.length && Math.random() < cfg.back) {
        const m = found[Math.floor(Math.random() * found.length)], v = m[0];
        const draft = /^[a-g]/.test(v) ? "cdefgab"[("cdefgab".indexOf(v[0]) + 1) % 7] + v.at(-1)
          : v.includes(".") ? String(+(v * 1.5).toFixed(2)) : String(+v + 1);
        out.push({ find: v, draft, i: start + m.index, local: true });
      }
      start += line.length + 1;
    }
    return out;
  }

  const tabs = (t) => [...(document.querySelectorAll?.("button") || [])].find((b) => b.textContent.trim() === t);
  const searchBox = () => document.querySelector('input[placeholder^="Search"]');
  function fill(box, value) {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(box, value);
    box.dispatchEvent(new Event("input", { bubbles: true }));
  }
  const group = (name) => /^(gm_|saw|sin|squ|sqr|tri|pulse|supersaw)/.test(name) ? "synths" : name.includes("_") ? "drum-machines" : "samples";
  async function search(name, id) {
    tabs("sounds")?.click();
    await wait(500, id);
    tabs(group(name))?.click();
    await wait(400, id);
    const box = searchBox();
    if (!box) return;
    const query = name.replace(/^gm_/, "").slice(0, 9);
    for (let i = 1; i <= query.length; i++) { fill(box, query.slice(0, i)); await wait(delay(), id); }
    await wait(rand(1200, 2500), id);
    fill(box, "");
  }

  async function perform(job, id) {
    const { code } = job;
    const revs = choose(code, [...job.revs, ...(cfg.mistakes ? typos(code) : []), ...rethinks(code)]);
    const events = [
      ...revs.map((r) => ({ at: r.i, order: 1, r })),
      { at: code.length, order: 2 },
    ].sort((a, b) => a.at - b.at || a.order - b.order);
    S.planned = revs.length; total = code.length;
    S.ai = revs.filter((r) => !r.typo && !r.local).length; S.offered = job.revs.length;
    {
      const sorted = [...revs].sort((a, b) => a.i - b.i);
      for (const r of sorted) {
        let at = r.i + r.find.length;
        for (let n = 0, lines = Math.random() < 0.6 ? 2 : 3; n < lines; n++) { const next = code.indexOf("\n", at + 1); at = next < 0 ? code.length : next; }
        for (const o of sorted) if (at > o.i && at < o.i + o.find.length) at = o.i + o.find.length;
        events.push({ at, order: 0.5, review: r });
      }
      events.sort((a, b) => a.at - b.at || a.order - b.order);
    }
    const names = job.sounds || [];
    for (const name of names) {
      let at = code.indexOf(name);
      if (at < 0) continue;
      for (const o of revs) if (at > o.i && at < o.i + o.find.length) at = o.i;
      events.push({ at, order: 0.7, sound: name });
    }
    events.sort((a, b) => a.at - b.at || a.order - b.order);
    let c = 0, pending = [], started = 0;
    const offset = (at) => pending.filter((r) => r.i < at).reduce((s, r) => s + r.draft.length - r.find.length, 0);
    const fix = async (r) => {
      const a = r.draft, b = r.find;
      let p = 0, s = 0;
      while (p < a.length && p < b.length && a[p] === b[p]) p++;
      while (s < a.length - p && s < b.length - p && a.at(-1 - s) === b.at(-1 - s)) s++;
      const pos = r.i + offset(r.i) + p;
      S.state = "correcting";
      await wait(r.typo ? rand(200, 800) : rand(1500, 4000), id);
      const doc = () => view.state.doc;
      const goal = pos + a.length - p - s;
      let line = doc().lineAt(view.state.selection.main.head).number;
      const last = doc().lineAt(goal).number;
      while (line !== last) {
        line += Math.sign(last - line);
        view.dispatch({ selection: { anchor: doc().line(line).to }, scrollIntoView: true });
        await wait(rand(90, 180), id);
      }
      view.dispatch({ selection: { anchor: goal }, scrollIntoView: true });
      await wait(rand(250, 600), id);
      for (let n = a.length - p - s; n > 0; n--) await edit(pos + n - 1, pos + n, "", delay() * 0.6, id);
      for (const name of names) if (b.includes(name) && !a.includes(name)) await search(name, id);
      await type(pos, b.slice(p, b.length - s), id, false);
      pending = pending.filter((x) => x !== r);
      S.state = "typing";
    };
    const sound = () => { play(); started ||= Date.now(); };
    for (const ev of events) {
      if (ev.at > c) { await type(c + offset(c), code.slice(c, ev.at), id, true); c = ev.at; }
      S.progress = c / code.length;
      if (ev.sound) { await search(ev.sound, id); continue; }
      if (ev.review) {
        if (pending.includes(ev.review)) await fix(ev.review);
        continue;
      }
      if (ev.r) {
        await type(ev.r.i + offset(ev.r.i), ev.r.draft, id, false);
        c = ev.r.i + ev.r.find.length;
        pending.push(ev.r);
        continue;
      }
    }
    for (const r of pending) await fix(r);
    await wait(rand(400, 1200), id);
    sound();
    await wait(3000, id);
    if (cfg.autoStop) {
      S.state = "playing";
      while (Date.now() - started < cfg.autoStop * 1000) await wait(200, id);
      halt();
    }
    S.state = "completed"; S.progress = 1;
    S.message = expected === code ? "" : "Final code differs from the original.";
  }

  window.__typer = {
    start(job) {
      view = findView();
      if (!view) return { state: "error", message: "Strudel editor not found. Reload the page." };
      const id = ++run;
      cfg = job.cfg; paused = false;
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: "" } });
      expected = "";
      Object.assign(S, { state: "typing", progress: 0, message: "", planned: 0 });
      perform(job, id).catch((e) => { if (e !== "stopped") Object.assign(S, { state: "error", message: String(e) }); });
      return S;
    },
    pause() { paused = true; S.state = "paused"; return S; },
    resume() {
      if (!paused) return S;
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: expected } });
      paused = false; S.state = "typing"; S.message = "";
      return S;
    },
    stop() { run++; paused = false; S.state = "stopped"; return S; },
    stopSong() { view ||= findView(); if (view) halt(); return S; },
    async sounds() {
      let names = Object.keys(window.soundMap?.get?.() || {});
      if (!names.length) {
        tabs("sounds")?.click();
        for (const t of ["samples", "drum-machines", "synths"]) {
          tabs(t)?.click();
          await sleep(500);
          const panel = searchBox()?.parentElement?.parentElement?.innerText || "";
          names.push(...[...panel.matchAll(/([A-Za-z]\w*)\(\d+\)/g)].map((m) => m[1]));
        }
      }
      return { names: [...new Set(names)].filter((n) => !n.startsWith("_")) };
    },
    status() {
      if (S.state === "typing" || S.state === "correcting") S.progress = Math.max(S.progress, Math.min(0.99, view.state.doc.length / total));
      return S;
    },
  };
})();