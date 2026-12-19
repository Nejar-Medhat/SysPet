(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const pet = $("fatosaWrap");
  const bubble = $("speechBubble");
  const scene = $("roomScene");
  const overlay = $("chatOverlay");
  const messages = $("chatMessages");
  let activity = "idle";
  let musicOn = false;
  let audioContext = null;
  let musicTimer = null;
  let metrics = null;
  let thresholds = {};
  let prediction = null;

  function say(text) {
    bubble.textContent = text;
    bubble.classList.remove("bubble-pop");
    void bubble.offsetWidth;
    bubble.classList.add("bubble-pop");
  }
  function setActivity(next, line) {
    activity = next;
    pet.classList.remove("dancing", "sleeping", "reading");
    if (next === "dance") pet.classList.add("dancing");
    if (next === "sleep") pet.classList.add("sleeping");
    if (next === "read") pet.classList.add("reading");
    if (next === "sleep") { pet.style.left = "24%"; pet.style.bottom = "20%"; }
    else if (next === "read") { pet.style.left = "74%"; pet.style.bottom = "15%"; }
    else if (next === "play" || next === "dance") { pet.style.left = "51%"; pet.style.bottom = "15%"; }
    else { pet.style.left = "54%"; pet.style.bottom = "15%"; }
    if (line) say(line);
  }
  function openChat() {
    overlay.classList.add("open"); overlay.setAttribute("aria-hidden", "false");
    setTimeout(() => $("chatInput").focus(), 80);
  }
  function closeChat() { overlay.classList.remove("open"); overlay.setAttribute("aria-hidden", "true"); }
  function addMessage(text, who) {
    const node = document.createElement("div");
    node.className = "message " + (who === "user" ? "user-message" : "fatosa-message");
    node.textContent = text; messages.appendChild(node); messages.scrollTop = messages.scrollHeight;
  }
  async function getJSON(url) {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error("API unavailable");
    return response.json();
  }
  async function refreshSystem() {
    try {
      const results = await Promise.all([getJSON("/api/metrics"), getJSON("/api/thresholds"), getJSON("/api/prediction").catch(() => null)]);
      metrics = results[0]; thresholds = results[1] || {}; prediction = results[2];
      const mood = prediction && (prediction.mood || prediction.prediction || prediction.status);
      $("systemMood").textContent = mood || "Live readings";
      $("systemMoodNote").textContent = "Connected to SysPet's live system data";
    } catch (error) {
      $("systemMood").textContent = "Not connected";
      $("systemMoodNote").textContent = "Open Fatosa through the SysPet web server";
    }
  }
  function metricValue(keys) {
    if (!metrics) return null;
    for (const key of keys) if (metrics[key] !== undefined && metrics[key] !== "") {
      const value = Number(metrics[key]); if (Number.isFinite(value)) return value;
    }
    return null;
  }
  function formatMetric(value, suffix) { return value === null ? "not available" : value.toFixed(1) + suffix; }
  function moodExplanation(question) {
    const q = question.toLowerCase();
    if (q.includes("tired") || q.includes("tire")) return `I become Tired when CPU usage reaches ${thresholds.CPU_THRESHOLD ?? "the configured CPU limit"}% or the 1-minute load reaches ${thresholds.LOAD_THRESHOLD ?? "the configured load limit"}. Those are the actual limits loaded by SysPet.`;
    if (q.includes("hungry") || (q.includes("why") && q.includes("disk"))) return `Hungry is linked to disk usage reaching ${thresholds.DISK_THRESHOLD ?? 85}%. My job is to remind you when storage is getting full.`;
    if (q.includes("fever") || q.includes("zombie")) return `Feverish is triggered when the zombie-process count reaches ${thresholds.ZOMBIE_THRESHOLD ?? 3}.`;
    if (q.includes("scared") || q.includes("security")) return "Scared is connected to a security event detected by SysPet's security checks.";
    if (q.includes("sleep") || q.includes("sleeping")) return `Sleeping is based on low CPU activity for about ${thresholds.SLEEPING_READINGS ?? "the configured number of readings"} readings, using the CPU limit ${thresholds.SLEEPING_CPU_LIMIT ?? "configured"}%.`;
    if (q.includes("worried")) return "Worried can come from the Brain's prediction that the system may have trouble within its prediction window.";
    if (q.includes("happy")) return "Happy is my normal mood when no higher-priority warning rule is active.";
    return null;
  }
  function answer(question) {
    const q = question.toLowerCase();
    const moodAnswer = moodExplanation(question); if (moodAnswer) return moodAnswer;
    if (/cpu|processor/.test(q)) return `Your latest CPU reading is ${formatMetric(metricValue(["CPU", "cpu"]), "%")}. My Tired CPU limit is ${thresholds.CPU_THRESHOLD ?? "not available"}%.`;
    if (/ram|memory/.test(q)) return `Your latest RAM reading is ${formatMetric(metricValue(["RAM", "ram", "Memory"]), "%")}. I read this from the live SysPet metrics.`;
    if (/disk|storage/.test(q)) return `Your latest disk usage is ${formatMetric(metricValue(["Disk", "DISK", "disk"]), "%")}. My Hungry limit is ${thresholds.DISK_THRESHOLD ?? 85}%.`;
    if (/status|health|computer|system/.test(q)) {
      if (!metrics) return "I can't reach the live metrics right now. Check that the SysPet web server and collector are running.";
      return `I can read your computer! CPU: ${formatMetric(metricValue(["CPU"]), "%")}, RAM: ${formatMetric(metricValue(["RAM"]), "%")}, Disk: ${formatMetric(metricValue(["Disk"]), "%")}. Current Brain prediction: ${prediction ? (prediction.mood || prediction.prediction || prediction.status || "available") : "not available"}.`;
    }
    if (/dance|music/.test(q)) { startMusic(); setActivity("dance", "You said dance? My favorite! 🎵"); return "Dance mode on! I made a tiny original tune just for this room. Press the music player again to pause it."; }
    if (/sleep|bed/.test(q)) { stopMusic(); setActivity("sleep", "Good night… I'll rest here for a little while. 🌙"); return "Sleep mode on. This is only my room activity; it doesn't change your computer's real mood."; }
    if (/play|toy/.test(q)) { setActivity("play", "Yay! Let's play! 🧸"); return "Let's play! Tap the toys in my room to visit them."; }
    if (/read|book/.test(q)) { setActivity("read", "A new story! I love reading. 📚"); return "I'm off to the bookshelf for a little reading time."; }
    if (/come/.test(q)) { setActivity("idle", "Coming!"); return "Here I am! I walked back to you."; }
    if (/what can|activity|do together/.test(q)) return "Tap my bed to let me sleep, the toys to play, the bookshelf to read, the phone to chat, or the music player to dance. You can also switch the room light.";
    if (/who are you|yourself|about you/.test(q)) return "I'm Fatosa, your friendly orange cat. I watch the system readings through SysPet, and this room is my little place to relax and play with you.";
    return "I'm still learning how to answer that. Try asking about CPU, RAM, disk, my seven moods, or tell me to dance, read, play, or sleep.";
  }
  async function submitChat(text) {
    const question = text.trim(); if (!question) return;
    addMessage(question, "user"); $("chatInput").value = "";
    const response = answer(question); addMessage(response, "fatosa"); say(response.length > 90 ? "I answered you in our chat! 💙" : response);
  }
  function startMusic() {
    if (musicOn) { stopMusic(); return; }
    musicOn = true; $("musicState").textContent = "PLAYING";
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) throw new Error("Audio not supported");
      audioContext = audioContext || new AudioCtx();
      const notes = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880, 698.46]; let index = 0;
      const playNote = () => {
        if (!musicOn || !audioContext) return;
        const osc = audioContext.createOscillator(); const gain = audioContext.createGain();
        osc.type = "sine"; osc.frequency.value = notes[index++ % notes.length]; gain.gain.setValueAtTime(.0001, audioContext.currentTime); gain.gain.exponentialRampToValueAtTime(.045, audioContext.currentTime + .025); gain.gain.exponentialRampToValueAtTime(.0001, audioContext.currentTime + .23); osc.connect(gain); gain.connect(audioContext.destination); osc.start(); osc.stop(audioContext.currentTime + .24);
      };
      playNote(); musicTimer = setInterval(playNote, 270);
    } catch (error) { say("This browser can't play the room tune right now."); }
    setActivity("dance", "Music time! Let's dance! 🎶");
  }
  function stopMusic() { musicOn = false; if (musicTimer) clearInterval(musicTimer); musicTimer = null; $("musicState").textContent = "PAUSED"; if (activity === "dance") setActivity("idle", "That was fun! Want to do something else?"); }
  function action(name) {
    if (name === "bed") { stopMusic(); setActivity("sleep", "Yaaawn… time for a little nap. 🌙"); }
    if (name === "books") { stopMusic(); setActivity("read", "I found a good story! 📚"); }
    if (name === "toys") { stopMusic(); setActivity("play", "Let's play together! 🧸"); }
    if (name === "phone") { say("Brrring! Hello! It's me, Fatosa! ☎"); openChat(); }
    if (name === "music") startMusic();
  }
  document.querySelectorAll("[data-action]").forEach((el) => { el.addEventListener("click", () => action(el.dataset.action)); el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); action(el.dataset.action); } }); });
  $("lightSwitch").addEventListener("click", () => { scene.classList.toggle("dimmed"); const isDim = scene.classList.contains("dimmed"); say(isDim ? "Cozy night mode! The room is getting sleepy. 🌙" : "Lights on! I can see you again. ✨"); });
  $("chatOpen").addEventListener("click", openChat); $("askOpen").addEventListener("click", openChat); $("chatClose").addEventListener("click", closeChat);
  overlay.addEventListener("click", (e) => { if (e.target === overlay) closeChat(); });
  $("chatForm").addEventListener("submit", (e) => { e.preventDefault(); submitChat($("chatInput").value); });
  document.querySelectorAll(".chat-suggestions button").forEach((button) => button.addEventListener("click", () => submitChat(button.dataset.question)));
  $("resetPet").addEventListener("click", () => { stopMusic(); setActivity("idle", "I'm back! What shall we do next? ✨"); });
  document.addEventListener("mousemove", (e) => { const rect = pet.getBoundingClientRect(); const dx = (e.clientX - (rect.left + rect.width / 2)) / window.innerWidth; pet.style.setProperty("--look-x", Math.max(-3, Math.min(3, dx * 8)) + "px"); });
  const now = new Date(); $("roomTime").textContent = now.getHours() < 12 ? "A lovely morning" : now.getHours() < 18 ? "A cozy afternoon" : "A peaceful evening";
  refreshSystem(); setInterval(refreshSystem, 5000);
  setTimeout(() => { if (activity === "idle") say("Hey! Are you there? Come and explore my room! 💙"); }, 45000);
})();

/* --- wardrobe: room moods, outfit, lighting --- */
(function () {
  "use strict";
  var scene = document.getElementById("roomScene");
  if (!scene || document.getElementById("wardrobe")) return;
  var pet = document.getElementById("fatosaWrap");
  var bubble = document.getElementById("speechBubble");

  var MOODS = [
    ["happy", "Happy", "Happy! Everything is calm right now.", "#ffe9a1"],
    ["tired", "Tired", "Tired... my CPU has been working hard.", "#f7c98b"],
    ["hungry", "Hungry", "Hungry! The disk is filling up.", "#e0c08a"],
    ["feverish", "Feverish", "Feverish... too many zombie processes.", "#ff9d9d"],
    ["scared", "Scared", "Scared! The security scan found something.", "#9aa7ff"],
    ["worried", "Worried", "Worried... the brain thinks trouble is coming.", "#a9c0d8"],
    ["sleeping", "Sleeping", "Sleeping... the machine is quiet.", "#5b6ea8"]
  ];

  var tint = document.createElement("div");
  tint.className = "room-tint";
  scene.appendChild(tint);

  var cap = document.createElement("span");
  cap.className = "nightcap";
  pet.appendChild(cap);

  var wd = document.createElement("div");
  wd.className = "wardrobe hotspot";
  wd.id = "wardrobe";
  wd.tabIndex = 0;
  wd.setAttribute("role", "button");
  wd.setAttribute("aria-label", "Wardrobe - choose a mood for the room");
  wd.innerHTML = '<div class="wd-body"><div class="wd-door left"></div><div class="wd-door right"></div><span class="wd-knob kl"></span><span class="wd-knob kr"></span></div><div class="wd-inside"><p class="wd-title">CHOOSE A MOOD</p><div class="wd-list"></div><button class="wd-auto" type="button">Automatic</button></div><span class="object-label">WARDROBE</span>';
  scene.appendChild(wd);

  var lamp = document.createElement("button");
  lamp.className = "desk-lamp";
  lamp.type = "button";
  lamp.setAttribute("aria-label", "Desk lamp");
  lamp.innerHTML = '<i class="dl-glow"></i><i class="dl-shade"></i><i class="dl-stand"></i>';
  scene.appendChild(lamp);

  var list = wd.querySelector(".wd-list");
  MOODS.forEach(function (m) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "wd-mood";
    b.innerHTML = '<span class="wd-dot" style="background:' + m[3] + '"></span>' + m[1];
    b.addEventListener("click", function (e) { e.stopPropagation(); pick(m); });
    list.appendChild(b);
  });

  function setRoomMood(id, line) {
    var keep = scene.className.split(/\s+/).filter(function (c) { return c && c.indexOf("mood-") !== 0; });
    scene.className = keep.join(" ");
    if (id) scene.classList.add("mood-" + id);
    pet.classList.remove("sleeping", "reading", "dancing", "pajamas");
    if (id === "sleeping") { pet.classList.add("sleeping", "pajamas"); }
    if (id === "tired") { pet.classList.add("reading"); }
    if (id === "happy") { pet.classList.add("dancing"); }
    if (line && bubble) {
      bubble.textContent = line;
      bubble.classList.remove("bubble-pop");
      void bubble.offsetWidth;
      bubble.classList.add("bubble-pop");
    }
    wd.classList.remove("open");
  }

  function pick(m) { setRoomMood(m[0], m[2] + " (room preview only)"); }

  wd.addEventListener("click", function (e) { e.stopPropagation(); wd.classList.toggle("open"); });
  wd.addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); wd.classList.toggle("open"); }
  });

  wd.querySelector(".wd-auto").addEventListener("click", function (e) {
    e.stopPropagation();
    setRoomMood(null, "Back to automatic - I follow your real system mood again.");
  });

  lamp.addEventListener("click", function (e) {
    e.stopPropagation();
    lamp.classList.toggle("on");
  });

  scene.addEventListener("click", function (e) {
    if (!wd.contains(e.target)) wd.classList.remove("open");
  });
})();
/* eyes follow the pointer */
(function(){var img=document.getElementById("fatosaCharacter");if(!img)return;
fetch("/fatosa.svg").then(function(r){return r.text()}).then(function(markup){
var box=document.createElement("div");box.innerHTML=markup;var svg=box.querySelector("svg");if(!svg)return;
svg.setAttribute("class",img.getAttribute("class"));svg.setAttribute("id","fatosaCharacter");
svg.setAttribute("role","img");svg.setAttribute("aria-label","Fatosa, your friendly robot red panda");
img.replaceWith(svg);var eyes=svg.querySelector("#eyes");if(!eyes)return;
eyes.style.transition="transform .18s ease-out";
function look(ev){var r=svg.getBoundingClientRect();var cx=r.left+r.width/2;var cy=r.top+r.height*0.42;
var dx=(ev.clientX-cx)/Math.max(300,window.innerWidth*0.55);
var dy=(ev.clientY-cy)/Math.max(240,window.innerHeight*0.55);
dx=Math.max(-1,Math.min(1,dx))*13;dy=Math.max(-1,Math.min(1,dy))*10;
eyes.style.transform="translate("+dx.toFixed(1)+"px,"+dy.toFixed(1)+"px)"}
document.addEventListener("mousemove",look);
document.addEventListener("mouseleave",function(){eyes.style.transform="translate(0,0)"});
}).catch(function(){});})();
/* autonomous idle behaviour + pause */
(function(){
var wrap=document.getElementById("fatosaWrap"),bubble=document.getElementById("speechBubble"),controls=document.querySelector(".room-controls");
if(!wrap||!bubble||!controls)return;
function say(t){bubble.textContent=t;bubble.classList.remove("bubble-pop");void bubble.offsetWidth;bubble.classList.add("bubble-pop")}
var btn=document.createElement("button");btn.type="button";btn.className="control-button secondary";btn.textContent="⏸ Pause idle";controls.appendChild(btn);
var on=true,last=Date.now();
document.addEventListener("click",function(){last=Date.now()},true);
var acts=[{a:"read",t:"I'll read a little. 📚"},{a:"play",t:"Want to play with me? 🧸"},{a:"idle",t:"Just resting here with you. 💙"},{a:"call",t:"Hey! Are you there?"}];
function busy(){return wrap.classList.contains("dancing")||wrap.classList.contains("sleeping")||wrap.classList.contains("reading")}
function step(){if(!on||document.hidden||busy()||Date.now()-last<25000)return;
var p=acts[Math.floor(Math.random()*acts.length)];if(p.a==="read")wrap.classList.add("reading");
say(p.t);setTimeout(function(){wrap.classList.remove("reading")},9000)}
setInterval(step,12000);
btn.addEventListener("click",function(){on=!on;btn.textContent=on?"⏸ Pause idle":"▶ Resume idle";say(on?"I'll wander a bit on my own. 💙":"Okay, I'll stay right here with you.");last=Date.now()});
})();
/* dark room sends Fatosa to bed */
(function(){
var wrap=document.getElementById("fatosaWrap"),scene=document.getElementById("roomScene"),sw=document.getElementById("lightSwitch"),bubble=document.getElementById("speechBubble");
if(!wrap||!scene||!sw||!bubble)return;
function say(t){bubble.textContent=t;bubble.classList.remove("bubble-pop");void bubble.offsetWidth;bubble.classList.add("bubble-pop")}
sw.addEventListener("click",function(){
if(scene.classList.contains("dimmed")){
setTimeout(function(){
if(!scene.classList.contains("dimmed"))return;
wrap.classList.remove("dancing","reading");wrap.classList.add("sleeping");
wrap.style.left="24%";wrap.style.bottom="20%";
say("It's dark… I'll go to bed. 🌙");
},1600);
}else{
wrap.classList.remove("sleeping");
wrap.style.left="54%";wrap.style.bottom="15%";
say("Lights on! I'm awake again. ✨");
}
});
})();

/* --- mood: the weather outside and what Fatosa wears --- */
(function () {
  "use strict";
  var scene = document.getElementById("roomScene");
  var wd = document.getElementById("wardrobe");
  var pet = document.getElementById("fatosaWrap");
  if (!scene || !wd || !pet) return;

  var sky = scene.querySelector(".window-sky");
  if (sky) {
    ["wx-moon", "wx-stars", "wx-rain", "wx-haze", "wx-bolt"].forEach(function (name) {
      var layer = document.createElement("i");
      layer.className = name;
      sky.appendChild(layer);
    });
  }

  ["party", "blanket", "bib", "compress", "drop"].forEach(function (name) {
    var piece = document.createElement("span");
    piece.className = "pet-" + name;
    pet.appendChild(piece);
  });

  var IDS = ["happy", "tired", "hungry", "feverish", "scared", "worried", "sleeping"];

  function dress(id) {
    IDS.forEach(function (m) { pet.classList.remove("mo-" + m); });
    if (id) pet.classList.add("mo-" + id);
  }

  wd.addEventListener("click", function (e) {
    var mood = e.target.closest ? e.target.closest(".wd-mood") : null;
    if (mood) {
      var id = (mood.textContent || "").trim().toLowerCase();
      dress(IDS.indexOf(id) === -1 ? null : id);
    } else if (e.target.closest && e.target.closest(".wd-auto")) {
      dress(null);
    }
  }, true);
})();

/* --- a chair for Fatosa, and music when she is happy --- */
(function () {
  "use strict";
  var scene = document.getElementById("roomScene");
  var wd = document.getElementById("wardrobe");
  var pet = document.getElementById("fatosaWrap");
  if (!scene || !wd || !pet) return;

  if (!scene.querySelector(".room-chair")) {
    var chair = document.createElement("div");
    chair.className = "room-chair";
    chair.innerHTML = '<i class="ch-back"></i><i class="ch-seat"></i><i class="ch-leg l"></i><i class="ch-leg r"></i>';
    scene.appendChild(chair);
  }

  var player = document.getElementById("music") || scene.querySelector(".music-player");
  var state = document.getElementById("musicState");

  function playing() {
    return !!state && (state.textContent || "").trim() === "PLAYING";
  }

  function musicFor(id) {
    if (!player || !state) return;
    if (id === "happy") {
      if (!playing()) player.click();
    } else if (playing()) {
      player.click();
    }
  }

  wd.addEventListener("click", function (e) {
    var mood = e.target.closest ? e.target.closest(".wd-mood") : null;
    if (mood) {
      musicFor((mood.textContent || "").trim().toLowerCase());
    } else if (e.target.closest && e.target.closest(".wd-auto")) {
      if (playing()) player.click();
    }
  }, true);
})();

/* --- thermometer and medicine box on the floor when Fatosa is feverish --- */
(function () {
  "use strict";
  var scene = document.getElementById("roomScene");
  if (!scene || scene.querySelector(".room-meds")) return;
  var meds = document.createElement("div");
  meds.className = "room-meds";
  meds.innerHTML = '<i class="med-thermo"></i><i class="med-box"></i>';
  scene.appendChild(meds);
})();

/* --- thermometer and medicine box on the floor when Fatosa is feverish --- */
(function () {
  "use strict";
  var scene = document.getElementById("roomScene");
  if (!scene || scene.querySelector(".room-meds")) return;
  var meds = document.createElement("div");
  meds.className = "room-meds";
  meds.innerHTML = '<i class="med-thermo"></i><i class="med-box"></i>';
  scene.appendChild(meds);
})();

/* --- tap the ball: a little game at the toy box --- */
(function () {
  "use strict";
  var scene = document.getElementById("roomScene");
  var toys = document.getElementById("toys") || (scene && scene.querySelector(".toy-box"));
  if (!scene || !toys || scene.querySelector(".game")) return;

  var game = document.createElement("div");
  game.className = "game";
  game.innerHTML =
    '<div class="game-head"><span>Tap the ball!</span><b class="game-time">20</b></div>' +
    '<div class="game-arena"><button class="game-ball" type="button" aria-label="ball"></button></div>' +
    '<p class="game-score">Score <b>0</b></p>' +
    '<button class="game-close" type="button">Close</button>';
  scene.appendChild(game);

  var arena = game.querySelector(".game-arena");
  var ball = game.querySelector(".game-ball");
  var timeEl = game.querySelector(".game-time");
  var scoreEl = game.querySelector(".game-score b");
  var closeBtn = game.querySelector(".game-close");
  var bubble = document.getElementById("speechBubble");

  var score = 0;
  var left = 20;
  var tick = null;
  var running = false;

  function place() {
    var maxX = Math.max(0, arena.clientWidth - ball.offsetWidth);
    var maxY = Math.max(0, arena.clientHeight - ball.offsetHeight);
    ball.style.left = Math.round(Math.random() * maxX) + "px";
    ball.style.top = Math.round(Math.random() * maxY) + "px";
  }

  function say(text) {
    if (!bubble) return;
    bubble.textContent = text;
    bubble.classList.remove("bubble-pop");
    void bubble.offsetWidth;
    bubble.classList.add("bubble-pop");
  }

  function finish() {
    running = false;
    if (tick) clearInterval(tick);
    tick = null;
    ball.style.display = "none";
    if (score >= 15) say("Wow, " + score + " points! You are fast! 🏆");
    else if (score >= 8) say(score + " points - that was fun! 🎾");
    else say(score + " points... rematch? 🧸");
  }

  function start() {
    score = 0;
    left = 20;
    scoreEl.textContent = "0";
    timeEl.textContent = "20";
    ball.style.display = "block";
    game.classList.add("open");
    place();
    running = true;
    if (tick) clearInterval(tick);
    tick = setInterval(function () {
      left -= 1;
      timeEl.textContent = left;
      if (left <= 0) finish();
    }, 1000);
  }

  function stop() {
    running = false;
    if (tick) clearInterval(tick);
    tick = null;
    game.classList.remove("open");
  }

  ball.addEventListener("click", function (e) {
    e.stopPropagation();
    if (!running) return;
    score += 1;
    scoreEl.textContent = score;
    place();
  });

  closeBtn.addEventListener("click", function (e) {
    e.stopPropagation();
    stop();
  });

  toys.addEventListener("click", function (e) {
    e.stopPropagation();
    start();
  }, true);
})();

/* --- a book and glasses for when Fatosa reads --- */
(function () {
  "use strict";
  var pet = document.getElementById("fatosaWrap");
  if (!pet || pet.querySelector(".pet-book")) return;
  var book = document.createElement("span");
  book.className = "pet-book";
  pet.appendChild(book);
  var glasses = document.createElement("span");
  glasses.className = "pet-glasses";
  pet.appendChild(glasses);
})();









/* --- when she finishes reading she closes the book and goes back to the middle --- */
(function () {
  "use strict";
  var pet = document.getElementById("fatosaWrap");
  var books = document.getElementById("books") || document.querySelector(".bookcase");
  var bubble = document.getElementById("speechBubble");
  if (!pet || !books) return;

  var timer = null;

  function say(text) {
    if (!bubble) return;
    bubble.textContent = text;
    bubble.classList.remove("bubble-pop");
    void bubble.offsetWidth;
    bubble.classList.add("bubble-pop");
  }

  function finish() {
    if (timer) clearTimeout(timer);
    timer = null;
    pet.classList.remove("reading");
    pet.style.left = "54%";
    pet.style.bottom = "15%";
    say("Done! That was a good chapter. 📖");
  }

  books.addEventListener("click", function () {
    if (timer) clearTimeout(timer);
    timer = setTimeout(finish, 15000);
  }, true);

  ["bed", "toys", "music", "phone", "wardrobe", "resetPet"].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) el.addEventListener("click", function () {
      if (timer) clearTimeout(timer);
      timer = null;
    }, true);
  });
})();
/* chat help button */
(function(){
  var header=document.querySelector(".chat-header");
  if(!header||document.getElementById("chatHelpBtn"))return;
  var btn=document.createElement("button");
  btn.id="chatHelpBtn";btn.type="button";btn.className="chat-help-btn";
  btn.setAttribute("aria-label","Questions you can ask Fatosa");
  btn.textContent="?";
  var closeBtn=document.getElementById("chatClose");
  if(closeBtn){header.insertBefore(btn,closeBtn);}else{header.appendChild(btn);}
  var panel=document.createElement("div");
  panel.className="chat-help";panel.id="chatHelpPanel";
  var groups=[
    ["About your computer",["What's my system status?","How is my CPU?","How is my RAM?","How is my disk?"]],
    ["About Fatosa",["Why are you tired?","Why are you hungry?","Why are you scared?","Why are you worried?","Who are you?"]],
    ["Things we can do",["What can we do?","Let's dance","Let's read","Let's play"]]
  ];
  var html="";
  groups.forEach(function(g){
    html+='<p style="margin:10px 0 6px;font:800 10px \'Space Grotesk\';letter-spacing:.12em;text-transform:uppercase;color:#9eeef0">'+g[0]+'</p>';
    html+='<div style="display:flex;flex-wrap:wrap;gap:6px">';
    g[1].forEach(function(q){
      html+='<button type="button" data-q="'+q+'" style="border:1px solid #5ee8f455;background:#1c3151;color:#e8f6ff;font:600 11px \'Space Grotesk\';padding:6px 10px;border-radius:999px;cursor:pointer;text-align:left">'+q+'</button>';
    });
    html+='</div>';
  });
  panel.innerHTML=html;
  header.insertAdjacentElement("afterend",panel);
  btn.addEventListener("click",function(){panel.classList.toggle("open");});
  panel.addEventListener("click",function(e){
    var t=e.target.closest("button[data-q]");if(!t)return;
    var input=document.getElementById("chatInput");
    var form=document.getElementById("chatForm");
    if(!input||!form)return;
    input.value=t.getAttribute("data-q");
    if(form.requestSubmit){form.requestSubmit();}else{form.dispatchEvent(new Event("submit",{cancelable:true,bubbles:true}));}
    panel.classList.remove("open");
  });
  if(closeBtn){closeBtn.addEventListener("click",function(){panel.classList.remove("open");});}
})();
