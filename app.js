(function(){
"use strict";
var DEFAULT_CONTACT = "ryan@twowheelsmarketing.com", LIMIT = 600;
var ICON = {
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5 11.5a7 7 0 0 0 14 0M12 18.5v3M8.5 21.5h7"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
  stop: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>'
};
var app = document.getElementById("app"), bar = document.getElementById("bar");
var S = { cfg: null, items: [], a: {}, cur: "", voice: {}, unsure: {}, by: "" }, backend = window.TWM_BACKEND, rec = null, stage = "", audioUrl = "", CONTACT = DEFAULT_CONTACT;
var KEY = "cq." + (backend.token || "none") + ".";

function esc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
function $(q, el){ return (el || app).querySelector(q); }
function A(id){ return S.a[id] || (S.a[id] = { text: "" }); }
function item(id){ return S.items.filter(function(c){ return c.id === id; })[0]; }
function say(id){ var c = item(id); return c ? (c.tab || c.title) : "this post"; }
function clock(s){ return Math.floor(s / 60) + ":" + ("0" + Math.floor(s % 60)).slice(-2); }
function store(k, v){ try { if (v === null) localStorage.removeItem(KEY + k); else localStorage.setItem(KEY + k, v); } catch (e) {} }
function recall(k){ try { return localStorage.getItem(KEY + k); } catch (e) { return null; } }

/* ---------- Saving ---------- */
// "base" is the last text we know the Sheet has. If someone else on the same link changed it, both versions are kept.
var timers = {}, busy = {}, again = {}, erased = {};
function tell(id, c, t){ var el = $("#saved"); if (id === S.cur && el){ el.className = "save-state " + c; el.textContent = t; } }
function merge(base, mine, theirs){
  if (mine === base || mine === theirs) return theirs;
  var extra = mine.indexOf(base) === 0 ? mine.slice(base.length) : mine;
  return [theirs.trim(), extra.trim()].filter(String).join("\n\n");
}
function setText(id, t){ A(id).text = t; var x = $("#box"); if (id === S.cur && x && x.value !== t){ x.value = t; grow(x); } if (id === S.cur) quick(); }
function draft(id, on){ store(id, on ? JSON.stringify({ text: A(id).text, done: !!A(id).done, base: A(id).base || "" }) : null); }
function save(id, now){ draft(id, true); clearTimeout(timers[id]); tell(id, "", "Saving"); timers[id] = setTimeout(function(){ push(id); }, now ? 0 : 900); }
function push(id){
  if (busy[id]){ again[id] = true; return; }
  var a = A(id), sent = a.text, done = !!a.done; busy[id] = true; again[id] = false;
  backend.save(id, { text: sent, done: done, by: S.by, base: a.base || "" }).then(function(r){
    busy[id] = false;
    if (r.conflict){ setText(id, merge(a.base || "", a.text, r.text)); a.base = r.text; return push(id); }
    a.base = sent;
    if (again[id] || a.text !== sent || !!a.done !== done) return push(id);
    draft(id, false); tell(id, "ok", backend.demo ? "Preview only, nothing is saved" : "Saved");
  }).catch(function(){ busy[id] = false; tell(id, "err", "Couldn't save. Check your connection. We'll keep trying."); clearTimeout(timers[id]); timers[id] = setTimeout(function(){ push(id); }, 5000); });
}

/* ---------- Page ---------- */
function months(){ var m = []; S.items.forEach(function(c){ if (m.indexOf(c.month) < 0) m.push(c.month); }); return m; }
function render(){
  var c = S.cfg;
  document.title = c.client + ": your take on our blog posts | Two Wheels Marketing";
  if (c.logo) document.getElementById("brands").insertAdjacentHTML("beforeend", '<span class="brand-sep" aria-hidden="true"></span><img class="client-logo' + (c.logo_style === "chip" ? " chip" : "") + '" src="' + esc(c.logo) + '" alt="' + esc(c.client) + '">');
  document.getElementById("h1").innerHTML = esc(c.client) + ",<br>tell us your take";
  document.getElementById("lede").textContent = c.intro || "Your opinions, stories and behind-the-counter details are what make these posts sound like you. Pick a post, talk or type, and we'll do the writing.";
  app.innerHTML = (backend.demo ? '<div class="panel warn demo"><p><strong>Preview.</strong> Nothing you type or record here is saved.</p></div>' : "") +
    '<div class="who"><label for="by">Your name</label><input type="text" id="by" maxlength="60" autocomplete="name" placeholder="So we know who to thank" value="' + esc(S.by) + '"><p class="hint">Several people can use this page. Quick notes are perfect, and you don\'t have to answer everything.</p></div>' +
    '<p class="progress" id="progress" aria-live="polite"></p><div id="tabs" role="group" aria-label="Choose a blog post"></div><div id="post"></div>' +
    '<footer><p>Have photos? Paste a SmugMug or Google Drive link in your answer.</p><p>Questions? Email <a href="mailto:' + esc(CONTACT) + '">' + esc(CONTACT) + "</a>.</p></footer>";
  var by = $("#by");
  by.addEventListener("input", function(){ S.by = by.value.trim(); store("by", S.by); });
  var first = S.items.filter(function(c){ return !A(c.id).done; })[0] || S.items[0];
  if (first) openItem(first.id);
}
function tabs(){
  var el = document.getElementById("tabs");
  el.innerHTML = months().map(function(m){
    return '<div class="month"><h2>' + esc(m) + '</h2><div class="cities">' + S.items.filter(function(c){ return c.month === m; }).map(function(c){
      return '<button type="button" class="city-tab' + (A(c.id).done ? " is-done" : "") + '" data-c="' + c.id + '" aria-selected="' + (c.id === S.cur) + '">' + (A(c.id).done ? "&#10003; " : "") + esc(c.tab || c.title) + "</button>";
    }).join("") + "</div></div>";
  }).join("");
  el.querySelectorAll("[data-c]").forEach(function(b){ b.addEventListener("click", function(){ openItem(b.dataset.c); }); });
  var pr = document.getElementById("progress"), done = S.items.filter(function(c){ return A(c.id).done; }).length;
  if (pr) pr.textContent = done ? done + " of " + S.items.length + " posts done" : "Tap a post, tell us what you know, then mark it done.";
}
function openItem(id, top){
  if (rec && rec.mode === "live" && id !== S.cur) rec.pause();
  S.cur = id; tabs(); draw();
  if (top) document.getElementById("post").scrollIntoView({ block: "start" });
}
function draw(){
  var id = S.cur, c = item(id), helps = c.helps || [], confirm = c.confirm || [];
  document.getElementById("post").innerHTML = '<section class="card">' +
    '<p class="kind">' + esc(c.month) + " &middot; " + esc(c.kind || "New post") + "</p>" +
    '<p class="title">' + esc(c.title) + "</p>" +
    (c.about ? '<p class="about">' + esc(c.about) + (c.url ? ' <a href="' + esc(c.url) + '" target="_blank" rel="noopener">See the current post</a>' : "") + "</p>" : "") +
    "<h2>" + esc(c.question) + "</h2>" +
    '<p class="easy">Talk or type, whichever is easier. Quick notes are perfect, and we\'ll do the writing.</p><div id="voice"></div>' +
    '<label class="or" for="box" id="boxlabel">Or type it here</label><textarea id="box" maxlength="20000" placeholder="Anything that comes to mind">' + esc(A(id).text) + '</textarea><p class="save-state" id="saved" aria-live="polite"></p><div class="quick" id="quick"></div>' +
    (confirm.length ? '<div class="panel confirm"><h3>Quick things to confirm</h3><p>Answer in the box above, or skip any you\'re not sure about.</p><ul>' + confirm.map(function(q){ return "<li>" + esc(q) + "</li>"; }).join("") + "</ul></div>" : "") +
    '<div class="helps" id="helps"><h2>What helps us most</h2><p>Skip anything that doesn\'t apply. The examples are made up, to show the kind of detail we\'re after.</p><ul>' +
    helps.map(function(h){ return "<li><h3>" + esc(h.title) + "</h3><p>" + esc(h.ask) + "</p>" + (h.eg ? '<p class="eg"><b>For example</b>' + esc(h.eg) + "</p>" : "") + "</li>"; }).join("") +
    '</ul></div><div class="finish" id="finish"></div></section>';
  var box = $("#box"); grow(box);
  box.addEventListener("input", function(){ A(id).text = box.value; grow(box); save(id); quick(); });
  voice(); finish();
}
function grow(t){ t.style.height = "auto"; t.style.height = t.scrollHeight + 2 + "px"; }
function nextOpen(id){ var list = S.items, i = list.map(function(c){ return c.id; }).indexOf(id); return list.slice(i + 1).concat(list.slice(0, i)).filter(function(c){ return !A(c.id).done; })[0]; }

function markDone(id){
  if (rec && rec.tag === id && stage !== "sending"){ rec.pause(); bar.querySelector(".what").textContent = "Submit your recording first"; return; }
  A(id).done = true; delete erased[id]; save(id, true); tabs(); finish();
}
// A done button always sits right under the answer
function quick(){
  var id = S.cur, el = $("#quick"); if (!el) return;
  var a = A(id), next = nextOpen(id), empty = !(a.text || "").trim() && !a.recordings;
  el.innerHTML = a.done
    ? '<div class="qd"><span class="tick">&#10003; Done</span>' + (next ? '<button type="button" class="btn slim" data-qnext>Next: ' + esc(say(next.id)) + "</button>" : "") + '<button type="button" class="link" data-qreopen>Mark as not done</button></div>'
    : '<button type="button" class="btn done slim" data-qdone>&#10003; ' + (empty ? "Nothing to add on this one" : "I'm done with this post") + "</button>";
  var q = $("[data-qdone]", el), x = $("[data-qnext]", el), r = $("[data-qreopen]", el);
  if (q) q.addEventListener("click", function(){ markDone(id); });
  if (x) x.addEventListener("click", function(){ openItem(next.id, true); });
  if (r) r.addEventListener("click", function(){ A(id).done = false; save(id, true); tabs(); finish(); });
}
function finish(){
  var id = S.cur, el = $("#finish"), next = nextOpen(id);
  el.innerHTML = (A(id).done
    ? '<div class="panel good"><h3>This post is done. Thank you!</h3><p>You can still add or change anything.</p>' + (next ? '<button type="button" class="btn" data-next>Go to ' + esc(say(next.id)) + "</button>" : "") + '<div class="redo"><button type="button" class="link" data-reopen>Mark as not done</button><button type="button" class="link" data-restart>Start over</button></div></div>'
    : (erased[id] ? '<div class="panel"><p>Your earlier answer was erased. <button type="button" class="link" data-undo>Bring it back</button></p></div>' : "") + '<button type="button" class="btn done" data-done>I\'m done with this post</button>') +
    '<p class="small">Please only share names and stories you have permission to use, and tell us about anything we should keep off the website.</p>';
  var d = $("[data-done]", el), x = $("[data-next]", el);
  if (d) d.addEventListener("click", function(){ markDone(id); });
  if (x) x.addEventListener("click", function(){ openItem(next.id, true); });
  var ro = $("[data-reopen]", el), rs = $("[data-restart]", el), un = $("[data-undo]", el);
  if (ro) ro.addEventListener("click", function(){ A(id).done = false; save(id, true); tabs(); finish(); });
  quick();
  if (rs) rs.addEventListener("click", function(){
    if (!rs.dataset.sure && A(id).text.trim()){ rs.dataset.sure = "1"; rs.textContent = "Tap again to erase your answer"; setTimeout(function(){ if (rs.isConnected){ delete rs.dataset.sure; rs.textContent = "Start over"; } }, 5000); return; }
    erased[id] = A(id).text; A(id).done = false; setText(id, ""); S.voice[id] = ""; S.unsure[id] = []; save(id, true); tabs(); voice(); finish();
    document.getElementById("post").scrollIntoView({ block: "start" });
  });
  if (un) un.addEventListener("click", function(){ setText(id, [erased[id], A(id).text.trim()].filter(String).join("\n\n")); delete erased[id]; save(id, true); voice(); finish(); });
}

/* ---------- Voice: the button in the card ---------- */
function voice(){
  var id = S.cur, v = S.voice[id], mine = rec && rec.tag === id, el = $("#voice"), h;
  var btn = '<button type="button" class="btn mic" data-rec>' + ICON.mic + (v || (A(id).recordings && A(id).text.trim()) ? "Record more" : "Record your answer") + "</button>";
  var priv = '<p class="allow">If you\'re asked to use the microphone, tap <strong>Allow</strong>.</p><p class="privacy">Recordings are saved to Two Wheels Marketing\'s private files and turned into text so we can write your posts.</p>';
  if (v === "blocked") h = '<div class="panel warn"><h3>We can\'t reach your microphone</h3><p><strong>If you opened this link inside another app</strong>, such as Slack or Gmail, open it in Safari or Chrome instead.</p><p><strong>If you tapped "Don\'t allow"</strong>, open your browser\'s settings for this website, switch Microphone to Allow, then reload.</p><p>Typing always works too.</p><button type="button" class="btn" data-rec>' + ICON.mic + "Try again</button></div>";
  else if (mine && rec.mode === "idle") h = '<div class="panel ask"><h3>Tap "Allow" to start</h3><p>Your phone or computer is asking if this page can use the microphone. That\'s how we hear your answer.</p></div>';
  else if (mine && stage !== "sending") h = '<div class="panel"><h3>' + (rec.mode === "live" ? "We're listening" : "Your recording is paused") + "</h3><p>Scroll down for ideas. The buttons stay at the bottom of your screen.</p></div>";
  else if (rec && stage !== "sending") h = '<div class="panel"><p>Submit your ' + esc(say(rec.tag)) + " recording first, then you can record this one.</p></div>";
  else if (v === "working") h = '<div class="panel good"><h3>Your recording is saved</h3><p>We\'re turning it into text now. It will show up in the box below.</p></div>';
  else if (v === "later") h = '<div class="panel good" style="margin-bottom:14px"><h3>Your recording is saved. We\'ll take it from here.</h3></div>' + btn;
  else if (v === "heard") h = '<div class="panel good" style="margin-bottom:14px"><h3>Here\'s what we heard</h3><p>It\'s in the box below. Fix anything that\'s off, or leave it as is.</p>' + ((S.unsure[id] || []).length ? "<p>We weren't sure about: <strong>" + S.unsure[id].map(esc).join(", ") + "</strong></p>" : "") + "</div>" + btn;
  else h = btn + priv;
  el.innerHTML = h;
  $("#boxlabel").textContent = v === "heard" ? "Your answer" : "Or type it here";
  var b = $("[data-rec]", el); if (b) b.addEventListener("click", start);
}
function start(){
  var id = S.cur;
  rec = new window.TWM_REC.Recorder(id, LIMIT, { change: changed, tick: tick }); stage = "";
  var asking = setTimeout(function(){ if (rec && rec.mode === "idle") voice(); }, 400); // only shows if the device is actually asking
  rec.start().then(function(){
    clearTimeout(asking); S.voice[id] = "";
    var t = $("#helps").getBoundingClientRect().top + scrollY - 14;
    window.scrollTo({ top: t, behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" });
  }, function(){ clearTimeout(asking); rec = null; S.voice[id] = "blocked"; voice(); drawBar(); });
}
function changed(){ if (stage !== "sending") stage = ""; drawBar(); if ($("#voice")) voice(); }

/* ---------- Voice: the bar that follows them down the page ---------- */
function b(act, cls, label, icon){ return '<button type="button" class="btn ' + cls + '" data-b="' + act + '">' + (icon ? ICON[icon] : "") + label + "</button>"; }
function drawBar(){
  document.body.classList.toggle("has-bar", !!rec); bar.hidden = !rec;
  if (audioUrl){ URL.revokeObjectURL(audioUrl); audioUrl = ""; }
  if (!rec) return;
  var live = rec.mode === "live", full = rec.secs >= LIMIT, h = '<div class="wrap' + (live ? "" : " still") + '"><div class="line"><span class="dot"></span><span class="timer" role="timer">' + clock(rec.secs) + "</span>";
  if (stage === "sending") h += '<span class="what">Sending. Keep this page open.</span></div>';
  else if (live) h += '<div class="level" aria-hidden="true">' + new Array(25).join("<i></i>") + '</div></div><p class="note" id="left" hidden></p><div class="acts">' + b("pause", "line2", "Pause", "pause") + b("stop", "", "Stop", "stop") + "</div>";
  else if (stage === "review" || stage === "retry" || full){
    audioUrl = URL.createObjectURL(rec.file());
    h += '<span class="what">' + (stage === "retry" ? "That didn't send" : full ? "You've reached 10 minutes" : "Ready to submit") + "</span></div>" +
      (stage === "retry" ? '<p class="note warn">Your recording is safe on this device. Check your connection and try again.</p>' : "") + '<audio controls src="' + audioUrl + '"></audio><div class="acts">' + (full ? "" : b("resume", "line2", "Keep recording")) + b("send", "go", stage === "retry" ? "Try again" : "Submit") + '</div><button type="button" class="link" data-b="over">Start over</button>';
  }
  else h += '<span class="what">' + (rec.why === "interrupted" ? "Paused by your phone" : rec.why === "restored" ? "You have an unsent recording" : "Paused") + '</span></div><div class="acts">' + b("resume", "line2", "Keep recording", "mic") + b("send", "go", "Submit") + '</div><button type="button" class="link" data-b="stop">Listen back or start over</button>';
  bar.innerHTML = h + "</div>";
  bar.querySelectorAll("[data-b]").forEach(function(x){ x.addEventListener("click", function(){ act(x.dataset.b, x); }); });
}
var lv = [];
function tick(r, v){
  var t = bar.querySelector(".timer"), L = bar.querySelectorAll(".level i"), left = $("#left", bar); if (!t) return;
  t.textContent = clock(r.secs); lv.push(v); lv = lv.slice(-L.length);
  L.forEach(function(i, k){ i.style.height = Math.max(12, Math.round((lv[lv.length - L.length + k] || 0) * 100)) + "%"; });
  if (LIMIT - r.secs <= 60 && left){ left.hidden = false; left.className = "note warn"; left.textContent = "Less than a minute left"; }
}
function act(what, el){
  var id = rec.tag, r = rec;
  if (what === "pause") return r.pause();
  if (what === "stop"){ r.pause(); stage = "review"; return drawBar(); }
  if (what === "resume"){ stage = ""; if (S.cur !== id) openItem(id); return r.start().catch(function(){ S.voice[id] = "blocked"; voice(); }); }
  if (what === "over"){
    if (!el.dataset.sure){ el.dataset.sure = "1"; el.textContent = "Tap again to delete this recording"; return; }
    return r.discard().then(function(){ rec = null; drawBar(); voice(); });
  }
  stage = "sending"; drawBar();
  backend.upload(id, r.rid, r.file(), S.by).then(function(key){
    return r.discard().then(function(){
      rec = null; stage = ""; A(id).recordings = (A(id).recordings || 0) + 1; S.voice[id] = "working"; drawBar(); voice(); quick(); $("#voice").scrollIntoView({ block: "center" });
      return backend.transcribe(key).then(function(x){
        var a = A(id);
        if (x.answer === undefined){ S.voice[id] = "later"; return; }
        S.unsure[id] = x.unsure || []; S.voice[id] = x.text ? "heard" : "later";
        setText(id, merge(a.base || "", a.text, x.answer)); a.base = x.answer;
        if (a.text !== x.answer) save(id, true);
      }).catch(function(){ S.voice[id] = "later"; });
    }).then(function(){ voice(); });
  }, function(){ stage = "retry"; drawBar(); });
}

function notice(title, text){ document.getElementById("lede").textContent = ""; app.innerHTML = '<div class="notice"><h2>' + title + "</h2><p>" + text + ' Questions? Email <a href="mailto:' + CONTACT + '">' + CONTACT + "</a>.</p></div>"; }
if (!backend.token){ notice("Use the link we sent you", "This page is personalized for each client, so it only opens from your own link."); return; }
S.by = recall("by") || "";
backend.load().then(function(r){
  if (!r || !r.ok) return notice("This link isn't active", "It may have been mistyped. We're happy to send a fresh one.");
  S.cfg = r.config; CONTACT = r.config.contact || DEFAULT_CONTACT;
  S.items = (r.config.items || []).map(function(c, i){ return Object.assign({ id: "p" + (i + 1) }, c); }); S.a = r.answers || {};
  S.items.forEach(function(c){
    var a = A(c.id), d = null; a.base = a.text;
    try { d = JSON.parse(recall(c.id)); } catch (e) {}
    if (d && typeof d.text === "string"){ a.base = d.base || ""; a.text = d.text; a.done = d.done; a.resend = true; } // typed before, but never reached us
  });
  render();
  S.items.forEach(function(c){ if (A(c.id).resend) save(c.id, true); });
  window.TWM_REC.load().then(function(saved){
    if (!saved || !item(saved.meta.tag)) return;
    rec = new window.TWM_REC.Recorder(saved.meta.tag, LIMIT, { change: changed, tick: tick }); rec.restore(saved); openItem(saved.meta.tag); drawBar();
  });
}).catch(function(){ notice("Couldn't load your page", "Check your connection and refresh."); });
})();
