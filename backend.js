/* Talks to the Sheet. The link's "c" is sent as "t", because Apps Script reserves "c" and "sid".
   ?c=demo shows the BIBIBOP preview from demo.json and saves nothing. */
(function(){
"use strict";
var URL_ = window.TWM_SCRIPT_URL, token = (new URLSearchParams(location.search).get("c") || "").trim().toLowerCase();
if (!/^[a-z0-9]{4,32}$/.test(token)) token = "";
function json(r){ return r.json(); }
function post(p){
  p.t = token;
  return fetch(URL_, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(p) }).then(json)
    .then(function(r){ if (!r || !r.ok) throw new Error(r && r.error || "failed"); return r; });
}
function base64(blob){ return new Promise(function(ok, no){ var f = new FileReader(); f.onload = function(){ ok(String(f.result).split(",")[1]); }; f.onerror = no; f.readAsDataURL(blob); }); }
if (token === "demo" || !URL_) {
  var wait = function(v){ return new Promise(function(ok){ setTimeout(function(){ ok(v); }, 300); }); };
  window.TWM_BACKEND = {
    token: token === "demo" ? "demo" : "", demo: true,
    load: function(){ return fetch("demo.json?v=1").then(json).then(function(cfg){ return { ok: true, config: cfg, answers: {} }; }); },
    save: function(){ return wait({ ok: true }); },
    upload: function(){ return wait("demo.r1"); },
    transcribe: function(){ return wait({ ok: true }); }
  };
  return;
}
window.TWM_BACKEND = {
  token: token,
  load: function(){ return fetch(URL_ + "?t=" + encodeURIComponent(token)).then(json); },
  save: function(item, a){ return post({ action: "save", item: item, text: a.text, done: a.done, by: a.by, base: a.base }); },
  upload: function(item, rid, blob, by){ return base64(blob).then(function(d){ return post({ action: "upload", item: item, rid: rid, by: by, data: d }); }).then(function(r){ return r.key; }); },
  transcribe: function(key){ return post({ action: "transcribe", key: key }); }
};
})();
