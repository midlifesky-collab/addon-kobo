// ワークスペースのブロックから、マイクラで動くJavaScript（main.js）を作る
import * as Blockly from "blockly";
import { javascriptGenerator } from "blockly/javascript";
import { EVENT_TYPES } from "./blocks";

// どの作品にも入る「お手伝い関数」。ブロック1つ = 関数1つ になっている
export const PRELUDE = `import { world, system, ItemStack, DisplaySlotId } from "@minecraft/server";

// ===== アドオン工房のお手伝い関数（自動で入ります） =====
// ctx = いま動いているブロックにとっての「じぶん」「あいて」「場所」
let ctx = { player: undefined, other: undefined, dim: undefined, loc: undefined, atPlayer: false, entity: undefined };

function setCtx(player, dim, loc, other, entity) {
  ctx = { player, other, dim: dim ?? player?.dimension, loc: loc ?? player?.location, atPlayer: !loc, entity };
}

const isPlayer = (e) => { try { return e?.typeId === "minecraft:player"; } catch { return false; } };

// プレイヤーの場所で起きることは、目の前（dist ブロック先）で起こす（自分がまきこまれないように）
function aim(dist) {
  const p = ctx.player;
  if (!ctx.atPlayer || !p) return ctx.loc;
  const d = p.getViewDirection();
  return { x: p.location.x + d.x * dist, y: p.location.y, z: p.location.z + d.z * dist };
}

function setEntityCtx(entity, other) {
  let dim, loc;
  try { dim = entity.dimension; loc = entity.location; } catch { /* もういないモブ */ }
  setCtx(isPlayer(other) ? other : undefined, dim, loc, undefined, entity);
}

function tryDo(name, fn) {
  try { fn(); } catch (e) { console.warn("[アドオン工房] " + name + ": " + e); }
}

const here = (dx = 0, dy = 0, dz = 0) => ({
  x: Math.floor(ctx.loc.x) + dx, y: Math.floor(ctx.loc.y) + dy, z: Math.floor(ctx.loc.z) + dz,
});

// ----- ゲームのしくみ -----
const game = { running: false, timeLeft: 0, timer: undefined };
const handlers = { start: [], end: [], timeup: [], turn: [], roundEnd: [] };
const landHandlers = {}; // マスの色 → 関数
const turn = { name: undefined, round: 0, waiting: false };
const SQUARE_BLOCK = { start: "minecraft:white_concrete", blue: "minecraft:blue_concrete", red: "minecraft:red_concrete", green: "minecraft:lime_concrete", star: "minecraft:gold_block" };
function board() { try { return JSON.parse(world.getDynamicProperty("kobo_board") ?? "null"); } catch { return null; } }
function saveBoard(b) { world.setDynamicProperty("kobo_board", JSON.stringify(b)); }
function paintSquare(sq) {
  tryDo("square", () => overworld().runCommand(\`fill \${sq.x - 1} \${sq.y - 1} \${sq.z - 1} \${sq.x + 1} \${sq.y - 1} \${sq.z + 1} \${SQUARE_BLOCK[sq.color]}\`));
}
function standOn(p, sq) { p.teleport({ x: sq.x + 0.5, y: sq.y, z: sq.z + 0.5 }, { dimension: overworld() }); }
const enterWatch = [];  // [場所名, 関数, 中にいる人]
const belowWatch = [];  // [場所名, 何ブロック下, 関数, 下にいる人]
const placeBreak = [];  // [場所名, 関数]
const stepWatch = [];   // [ブロックID, 関数, 乗っている人]
const mobEnterWatch = []; // [モブID, 場所名, 関数, 中にいるモブ]
const disguises = new Map(); // プレイヤーID → { entity, last, still, name }
const near = (l, at, r = 2.5) => at && Math.abs(l.x - at.x - 0.5) < r && Math.abs(l.z - at.z - 0.5) < r && Math.abs(l.y - at.y - (r < 2 ? 0.5 : 0)) < r + 0.5;
const mobLandWatch = []; // [モブID, 関数, 空中にいるモブ]
// モブを最後にけった・投げたプレイヤー
const ownerOf = (e) => { try { const id = e.getDynamicProperty("kobo_by"); return id ? world.getEntity(id) : undefined; } catch { return undefined; } };
const setOwner = (e, p) => tryDo("owner", () => e.setDynamicProperty("kobo_by", p?.id));
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const overworld = () => world.getDimension("overworld");

function places() {
  try { return JSON.parse(world.getDynamicProperty("kobo_places") ?? "{}"); } catch { return {}; }
}
function fire(name) {
  for (const fn of handlers[name]) { setCtx(undefined, overworld(), undefined); tryDo(name, fn); }
}
function scoreBoard() {
  let o = world.scoreboard.getObjective("kobo_point");
  if (!o) {
    o = world.scoreboard.addObjective("kobo_point", "ポイント");
    world.scoreboard.setObjectiveAtDisplaySlot(DisplaySlotId.Sidebar, { objective: o });
  }
  return o;
}
const teamTag = (t) => "kobo_team_" + t;
const TEAMS = ["red", "blue", "oni", "runner", "out"];
const playersOf = (team) =>
  world.getAllPlayers().filter((p) => team === "all" || p.hasTag(teamTag(team)));
const samePos = (a, b) =>
  a && b && Math.floor(a.x) === b.x && Math.floor(a.y) === b.y && Math.floor(a.z) === b.z;

// 場所に入った・落ちた・ブロックに乗った・モブが着いた を見はる（0.2秒ごと）
system.runInterval(() => {
  for (const w of mobLandWatch) {
    let mobs = [];
    try { mobs = overworld().getEntities({ type: w[0] }); } catch { /* なし */ }
    for (const e of mobs) {
      let onGround = false;
      try { onGround = e.isOnGround; } catch { continue; }
      if (!onGround) w[2].add(e.id);
      else if (w[2].has(e.id)) { w[2].delete(e.id); setCtx(ownerOf(e), e.dimension, e.location, undefined, e); tryDo("land", w[1]); }
    }
  }
  if (!enterWatch.length && !belowWatch.length && !stepWatch.length && !mobEnterWatch.length) return;
  const pl = places();
  for (const w of mobEnterWatch) {
    const at = pl[w[1]];
    let mobs = [];
    try { mobs = overworld().getEntities({ type: w[0] }); } catch { /* なし */ }
    for (const e of mobs) {
      const inside = near(e.location, at, w[4]);
      if (inside && !w[3].has(e.id)) { w[3].add(e.id); setCtx(ownerOf(e), e.dimension, e.location, undefined, e); tryDo("mobEnter", w[2]); }
      if (!inside) w[3].delete(e.id);
    }
  }
  for (const p of world.getAllPlayers()) {
    const l = p.location;
    if (stepWatch.length) {
      let under;
      try { under = p.dimension.getBlock({ x: l.x, y: l.y - 0.3, z: l.z })?.typeId; } catch { /* 読みこみ中 */ }
      for (const w of stepWatch) {
        if (under === w[0] && !w[2].has(p.id)) { w[2].add(p.id); setCtx(p); tryDo("step", w[1]); }
        if (under !== w[0]) w[2].delete(p.id);
      }
    }
    for (const w of enterWatch) {
      const at = pl[w[0]];
      const inside = near(l, at);
      if (inside && !w[2].has(p.id)) { w[2].add(p.id); setCtx(p); tryDo("enter", w[1]); }
      if (!inside) w[2].delete(p.id);
    }
    for (const w of belowWatch) {
      const at = pl[w[0]];
      const below = at && l.y < at.y - w[1];
      if (below && !w[3].has(p.id)) { w[3].add(p.id); setCtx(p); tryDo("below", w[2]); }
      if (!below) w[3].delete(p.id);
    }
  }
}, 4);

world.afterEvents.playerBreakBlock.subscribe((ev) => {
  if (!placeBreak.length) return;
  const pl = places();
  for (const [name, fn] of placeBreak) {
    if (samePos(ev.block.location, pl[name])) { setCtx(ev.player, ev.dimension, ev.block.location); tryDo("break", fn); }
  }
});

// 化けたブロックを、プレイヤーについていかせる（止まって2秒たつと、マスにぴったり合う）
system.runInterval(() => {
  for (const [id, d] of disguises) {
    const p = world.getEntity(id);
    if (!p) { tryDo("disguise", () => d.entity.remove()); disguises.delete(id); continue; }
    const l = p.location;
    const moved = Math.abs(l.x - d.last.x) + Math.abs(l.y - d.last.y) + Math.abs(l.z - d.last.z) > 0.03;
    d.last = { x: l.x, y: l.y, z: l.z };
    d.still = moved ? 0 : d.still + 1;
    const pos = d.still >= 40 ? { x: Math.floor(l.x) + 0.5, y: Math.floor(l.y + 0.1), z: Math.floor(l.z) + 0.5 } : l;
    tryDo("disguise", () => d.entity.teleport(pos, { dimension: p.dimension }));
  }
}, 1);

const foundHandlers = [];
world.afterEvents.entityHitEntity.subscribe((ev) => {
  if (!foundHandlers.length) return;
  for (const [id, d] of disguises) {
    if (d.entity.id !== ev.hitEntity.id) continue;
    const owner = world.getEntity(id);
    const by = ev.damagingEntity;
    for (const fn of foundHandlers) { setCtx(owner, undefined, undefined, isPlayer(by) ? by : undefined); tryDo("found", fn); }
  }
});

const TEAM_COLOR = { red: "§c", blue: "§9", oni: "§4", runner: "§a", out: "§7" };

const kobo = {
  // --- メッセージ・画面 ---
  message(t) { tryDo("message", () => world.sendMessage(String(t))); },
  say(t) { tryDo("say", () => ctx.player?.sendMessage(String(t))); },
  title(t) { tryDo("title", () => ctx.player?.onScreenDisplay.setTitle(String(t))); },
  actionbar(t) { tryDo("actionbar", () => ctx.player?.onScreenDisplay.setActionBar(String(t))); },
  sound(id) {
    tryDo("sound", () => ctx.player ? ctx.player.playSound(id) : ctx.dim?.playSound(id, ctx.loc));
  },
  particle(id) { tryDo("particle", () => ctx.dim?.spawnParticle(id, { x: ctx.loc.x, y: ctx.loc.y + 1, z: ctx.loc.z })); },
  later(sec, fn) {
    const saved = ctx;
    system.runTimeout(() => { ctx = saved; fn(); }, Math.max(1, Math.round(Number(sec) * 20)));
  },
  // --- せかい ---
  explode(power) { tryDo("explode", () => ctx.dim?.createExplosion(aim(6), Number(power), { breaksBlocks: true })); },
  lightning() { tryDo("lightning", () => ctx.dim?.spawnEntity("minecraft:lightning_bolt", aim(5))); },
  spawn(id, n) {
    tryDo("spawn", () => {
      for (let i = 0; i < Math.min(Number(n), 50); i++) {
        ctx.dim?.spawnEntity(id, { x: ctx.loc.x + Math.random() * 4 - 2, y: ctx.loc.y + 1, z: ctx.loc.z + Math.random() * 4 - 2 });
      }
    });
  },
  place(id, dx, dy, dz) { tryDo("place", () => ctx.dim?.getBlock(here(dx, dy, dz))?.setType(id)); },
  placeRandom(list, dx, dy, dz) { kobo.place(pick(list), dx, dy, dz); },
  room(id, size) {
    tryDo("room", () => {
      const r = Math.floor(size / 2), a = here(-r, -1, -r), b = here(r, size - 2, r);
      ctx.dim?.runCommand(\`fill \${a.x} \${a.y} \${a.z} \${b.x} \${b.y} \${b.z} \${id} hollow\`);
    });
  },
  floor(id, size) {
    tryDo("floor", () => {
      const r = Math.floor(size / 2), a = here(-r, -1, -r), b = here(r, -1, r);
      ctx.dim?.runCommand(\`fill \${a.x} \${a.y + 1} \${a.z} \${b.x} \${a.y + 6} \${b.z} air\`);
      ctx.dim?.runCommand(\`fill \${a.x} \${a.y} \${a.z} \${b.x} \${b.y} \${b.z} \${id}\`);
    });
  },
  command(c) { tryDo("command", () => (ctx.dim ?? overworld()).runCommand(String(c))); },
  // --- プレイヤー ---
  give(id, n) {
    tryDo("give", () => {
      const inv = ctx.player?.getComponent("minecraft:inventory")?.container;
      for (let i = 0; i < Math.min(Number(n), 64); i++) inv?.addItem(new ItemStack(id, 1));
    });
  },
  giveRandom(list, n) { kobo.give(pick(list), n); },
  effect(id, sec, amp) {
    tryDo("effect", () => ctx.player?.addEffect(id, Math.round(Number(sec) * 20), { amplifier: Math.max(0, amp - 1), showParticles: true }));
  },
  jump(n) {
    tryDo("jump", () => { const p = ctx.player; p?.teleport({ x: p.location.x, y: p.location.y + Number(n), z: p.location.z }); });
  },
  clearInventory() { tryDo("clear", () => ctx.player?.getComponent("minecraft:inventory")?.container?.clearAll()); },
  heal() { tryDo("heal", () => ctx.player?.getComponent("minecraft:health")?.resetToMaxValue()); },
  gamemode(m) { tryDo("gamemode", () => ctx.player?.runCommand("gamemode " + m)); },
  knockback(power) {
    tryDo("knockback", () => {
      const p = ctx.player;
      if (!p) return;
      let dx, dz;
      if (ctx.other) { dx = p.location.x - ctx.other.location.x; dz = p.location.z - ctx.other.location.z; }
      else { const d = p.getViewDirection(); dx = -d.x; dz = -d.z; }
      if (Math.hypot(dx, dz) < 0.1) { const d = p.getViewDirection(); dx = -d.x; dz = -d.z; }
      const len = Math.hypot(dx, dz) || 1;
      p.applyKnockback({ x: (dx / len) * Number(power), z: (dz / len) * Number(power) }, 0.4 + Number(power) * 0.1);
    });
  },
  playerName() { return ctx.player?.name ?? ""; },
  otherName() { return ctx.other?.name ?? ""; },
  sneaking() { return ctx.player?.isSneaking ?? false; },
  height() { return Math.floor(ctx.loc?.y ?? 0); },
  playerCount() { return world.getAllPlayers().length; },
  // --- ゲームの流れ ---
  on(name, fn) { handlers[name].push(fn); },
  onEnter(place, fn) { enterWatch.push([place, fn, new Set()]); },
  onBelow(place, n, fn) { belowWatch.push([place, Number(n), fn, new Set()]); },
  onBreakAt(place, fn) { placeBreak.push([place, fn]); },
  running() { return game.running; },
  startGame() {
    if (game.running) return;
    game.running = true;
    const show = (t) => world.getAllPlayers().forEach((p) => tryDo("countdown", () => { p.onScreenDisplay.setTitle(t); p.playSound("random.orb"); }));
    show("3");
    system.runTimeout(() => show("2"), 20);
    system.runTimeout(() => show("1"), 40);
    system.runTimeout(() => { show("スタート！"); fire("start"); }, 60);
  },
  endGame() {
    if (!game.running) return;
    game.running = false;
    if (game.timer !== undefined) system.clearRun(game.timer);
    game.timer = undefined;
    fire("end");
    // 名前の色をもとにもどす
    world.getAllPlayers().forEach((p) => tryDo("nameTag", () => { if (!disguises.has(p.id)) p.nameTag = p.name; }));
  },
  timeLimit(sec) {
    if (game.timer !== undefined) system.clearRun(game.timer);
    game.timeLeft = Math.round(Number(sec));
    game.timer = system.runInterval(() => {
      game.timeLeft--;
      world.getAllPlayers().forEach((p) => tryDo("timer", () => p.onScreenDisplay.setActionBar("のこり " + game.timeLeft + " 秒")));
      if (game.timeLeft <= 0) {
        system.clearRun(game.timer);
        game.timer = undefined;
        fire("timeup");
      }
    }, 20);
  },
  timeLeft() { return game.timeLeft; },
  // --- みんな・チーム ---
  each(team, fn) {
    const saved = ctx;
    for (const p of playersOf(team)) { setCtx(p, undefined, undefined, saved.other); tryDo("each", fn); }
    ctx = saved;
  },
  setTeam(team) {
    tryDo("team", () => { const p = ctx.player; if (!p) return; TEAMS.forEach((t) => p.removeTag(teamTag(t))); p.addTag(teamTag(team)); });
    // 頭の上の名前に、チームの色をつける
    tryDo("teamColor", () => { const p = ctx.player; if (p && !disguises.has(p.id)) p.nameTag = (TEAM_COLOR[team] ?? "") + p.name; });
  },
  isTeam(team) { return team === "all" || (ctx.player?.hasTag(teamTag(team)) ?? false); },
  otherIsTeam(team) { return isPlayer(ctx.other) && (team === "all" || ctx.other.hasTag(teamTag(team))); },
  teamCount(team) { return playersOf(team).length; },
  splitTeams() {
    const ps = world.getAllPlayers().sort(() => Math.random() - 0.5);
    ps.forEach((p, i) => { setCtx(p); kobo.setTeam(i % 2 ? "blue" : "red"); });
  },
  pickOni(n) {
    const ps = world.getAllPlayers().sort(() => Math.random() - 0.5);
    ps.forEach((p, i) => { setCtx(p); kobo.setTeam(i < n ? "oni" : "runner"); });
  },
  // --- ポイント ---
  addPoint(who, n) {
    tryDo("point", () => { const p = who === "other" ? ctx.other : ctx.player; if (isPlayer(p)) scoreBoard().addScore(p, Number(n)); });
  },
  point() { try { return scoreBoard().getScore(ctx.player) ?? 0; } catch { return 0; } },
  resetPoints() {
    tryDo("reset", () => {
      if (world.scoreboard.getObjective("kobo_point")) world.scoreboard.removeObjective("kobo_point");
      const o = scoreBoard();
      world.getAllPlayers().forEach((p) => o.setScore(p, 0));
    });
  },
  ranking() {
    tryDo("ranking", () => {
      const o = scoreBoard();
      const list = world.getAllPlayers().map((p) => [p, o.getScore(p) ?? 0]).sort((a, b) => b[1] - a[1]);
      if (!list.length) return;
      world.sendMessage("===== けっか発表 =====");
      list.forEach(([p, s], i) => world.sendMessage((i + 1) + "位  " + p.name + "  " + s + "ポイント"));
      world.getAllPlayers().forEach((p) => { p.onScreenDisplay.setTitle("優勝 " + list[0][0].name + "！"); p.playSound("random.levelup"); });
    });
  },
  // --- プレイヤーごとの数（ストック・ラップ・ダメージなど） ---
  addVar(who, name, n) {
    tryDo("var", () => { const p = who === "other" ? ctx.other : ctx.player; if (isPlayer(p)) p.setDynamicProperty("kobo_v_" + name, kobo.getVar(name, p) + Number(n)); });
  },
  setVar(who, name, n) {
    tryDo("var", () => { const p = who === "other" ? ctx.other : ctx.player; if (isPlayer(p)) p.setDynamicProperty("kobo_v_" + name, Number(n)); });
  },
  getVar(name, p = ctx.player) { try { return Number(p?.getDynamicProperty("kobo_v_" + name) ?? 0); } catch { return 0; } },
  // --- 化ける ---
  disguise(type) {
    tryDo("disguise", () => {
      const p = ctx.player;
      if (!p) return;
      kobo.undisguise();
      const entity = p.dimension.spawnEntity(type, p.location);
      disguises.set(p.id, { entity, last: { ...p.location }, still: 0 });
      p.addEffect("invisibility", 20000000, { showParticles: false });
      p.nameTag = " ";
    });
  },
  undisguise() {
    tryDo("undisguise", () => {
      const p = ctx.player;
      const d = p && disguises.get(p.id);
      if (!d) return;
      disguises.delete(p.id);
      tryDo("remove", () => d.entity.remove());
      p.removeEffect("invisibility");
      p.nameTag = p.name;
    });
  },
  isDisguised() { return ctx.player ? disguises.has(ctx.player.id) : false; },
  onFound(fn) { foundHandlers.push(fn); },
  // --- モブ ---
  kick(power) {
    tryDo("kick", () => {
      const e = ctx.entity, p = ctx.player;
      if (!e) return;
      const d = p ? p.getViewDirection() : { x: 0, y: 0, z: 0 };
      if (p) setOwner(e, p);
      e.applyImpulse({ x: d.x * Number(power), y: 0.25 + Math.max(0, d.y) * Number(power), z: d.z * Number(power) });
    });
  },
  removeMobs(id) { tryDo("removeMobs", () => overworld().getEntities({ type: id }).forEach((e) => e.remove())); },
  spawnAt(id, name) {
    tryDo("spawnAt", () => { const at = places()[name]; if (at) overworld().spawnEntity(id, { x: at.x + 0.5, y: at.y + 0.5, z: at.z + 0.5 }); });
  },
  onStep(id, fn) { stepWatch.push([id, fn, new Set()]); },
  onMobEnter(id, name, r, fn) { mobEnterWatch.push([id, name, fn, new Set(), Number(r)]); },
  onMobLand(id, fn) { mobLandWatch.push([id, fn, new Set()]); },
  removeThis() { tryDo("removeThis", () => ctx.entity?.remove()); },
  // 場所から場所へ、山なりに投げる（強さが大きいほど、はやくてまっすぐ）
  throwMob(id, from, to, power) {
    tryDo("throwMob", () => {
      const pl = places(), a = pl[from], b = pl[to];
      if (!a || !b) return;
      const start = { x: a.x + 0.5, y: a.y + 1.5, z: a.z + 0.5 };
      const e = overworld().spawnEntity(id, start);
      const dx = b.x + 0.5 - start.x, dz = b.z + 0.5 - start.z, dy = b.y + 1 - start.y;
      const t = Math.max(6, 40 / Number(power)); // 着くまでの時間（tick）
      const drag = (1 - Math.pow(0.91, t)) / 0.09; // 空気でおそくなる分
      e.applyImpulse({ x: dx / drag, y: (dy + 0.04 * t * t) / t * 1.1, z: dz / drag });
    });
  },
  // 見ている向きに投げる（投げた人が「じぶん」として記録される）
  throwLook(id, power) {
    tryDo("throwLook", () => {
      const p = ctx.player;
      if (!p) return;
      const d = p.getViewDirection();
      const e = p.dimension.spawnEntity(id, { x: p.location.x + d.x, y: p.location.y + 1.5 + d.y, z: p.location.z + d.z });
      setOwner(e, p);
      e.applyImpulse({ x: d.x * Number(power), y: d.y * Number(power) + 0.1, z: d.z * Number(power) });
    });
  },
  // --- ぬる・数える ---
  paint(id, r) {
    tryDo("paint", () => {
      const R = Math.round(Number(r));
      for (let x = -R; x <= R; x++) for (let y = -R; y <= R; y++) for (let z = -R; z <= R; z++) {
        if (x * x + y * y + z * z > R * R + 0.5) continue;
        const b = ctx.dim?.getBlock(here(x, y, z));
        if (b && b.typeId !== "minecraft:air" && b.typeId !== "minecraft:glass") b.setType(id);
      }
    });
  },
  paintTeam(r) {
    const p = ctx.player;
    const id = p?.hasTag(teamTag("red")) ? "minecraft:red_wool" : p?.hasTag(teamTag("blue")) ? "minecraft:blue_wool" : undefined;
    if (id) kobo.paint(id, r);
  },
  countBlocks(name, size, id) {
    let n = 0;
    tryDo("count", () => {
      const at = places()[name];
      if (!at) return;
      const r = Math.floor(Number(size) / 2), d = overworld();
      for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) {
        if (d.getBlock({ x: at.x + x, y: at.y - 1, z: at.z + z })?.typeId === id) n++;
      }
    });
    return n;
  },
  itemCount(id) {
    let n = 0;
    tryDo("itemCount", () => {
      const inv = ctx.player?.getComponent("minecraft:inventory")?.container;
      for (let i = 0; inv && i < inv.size; i++) { const it = inv.getItem(i); if (it?.typeId === id) n += it.amount; }
    });
    return n;
  },
  distance(name) {
    const at = places()[name];
    if (!at || !ctx.loc) return 0;
    return Math.round(Math.hypot(ctx.loc.x - at.x - 0.5, ctx.loc.z - at.z - 0.5));
  },
  // --- すごろく ---
  buildBoard(side) {
    tryDo("board", () => {
      const n = Math.max(3, Math.round(Number(side))), S = 3, o = here(0, 0, 0), max = (n - 1) * S;
      const cells = [];
      for (let k = 0; k < n - 1; k++) cells.push([k, 0]);
      for (let k = 0; k < n - 1; k++) cells.push([n - 1, k]);
      for (let k = 0; k < n - 1; k++) cells.push([n - 1 - k, n - 1]);
      for (let k = 0; k < n - 1; k++) cells.push([0, n - 1 - k]);
      const PATTERN = ["blue", "blue", "red", "blue", "green", "blue", "red", "blue"];
      const squares = cells.map(([cx, cz], i) => ({
        x: o.x + cx * S, y: o.y, z: o.z + cz * S,
        color: i === 0 ? "start" : i === Math.floor(cells.length / 2) ? "star" : PATTERN[i % PATTERN.length],
      }));
      const d = overworld();
      d.runCommand(\`fill \${o.x - 2} \${o.y} \${o.z - 2} \${o.x + max + 2} \${o.y + 6} \${o.z + max + 2} air\`);
      d.runCommand(\`fill \${o.x - 2} \${o.y - 1} \${o.z - 2} \${o.x + max + 2} \${o.y - 1} \${o.z + max + 2} grass_block\`);
      squares.forEach(paintSquare);
      saveBoard({ squares });
      // まん中を「ボードのまん中」という場所にする（ミニゲームなどに使える）
      const pl = places();
      pl["ボードのまん中"] = { x: o.x + Math.floor(max / 2), y: o.y, z: o.z + Math.floor(max / 2) };
      world.setDynamicProperty("kobo_places", JSON.stringify(pl));
    });
  },
  goSquare(n) {
    tryDo("goSquare", () => {
      const b = board(), p = ctx.player;
      if (!b || !p) return;
      const i = ((Math.round(Number(n)) % b.squares.length) + b.squares.length) % b.squares.length;
      p.setDynamicProperty("kobo_v_マス", i);
      standOn(p, b.squares[i]);
    });
  },
  move(n) {
    const b = board(), p = ctx.player, saved = ctx;
    if (!b || !p) return;
    const steps = Math.max(0, Math.round(Number(n)));
    let i = kobo.getVar("マス", p);
    for (let k = 1; k <= steps; k++) {
      system.runTimeout(() => {
        i = (i + 1) % b.squares.length;
        tryDo("move", () => { p.setDynamicProperty("kobo_v_マス", i); standOn(p, b.squares[i]); p.playSound("random.click"); });
        if (k === steps) {
          const color = board()?.squares[i]?.color;
          system.runTimeout(() => { for (const fn of landHandlers[color] ?? []) { ctx = saved; setCtx(p); tryDo("land", fn); } }, 10);
        }
      }, k * 8);
    }
  },
  onLand(color, fn) { (landHandlers[color] ??= []).push(fn); },
  moveStar() {
    tryDo("moveStar", () => {
      const b = board();
      if (!b) return;
      const old = b.squares.find((s) => s.color === "star");
      const blues = b.squares.filter((s) => s.color === "blue");
      if (!blues.length) return;
      const next = pick(blues);
      if (old) { old.color = "blue"; paintSquare(old); }
      next.color = "star";
      paintSquare(next);
      saveBoard(b);
      world.sendMessage("スターが べつのマスに うつった！");
    });
  },
  // --- じゅんばん（ターン） ---
  startTurns() { turn.name = undefined; turn.round = 1; turn.waiting = false; kobo.nextTurn(); },
  nextTurn() {
    if (!game.running) return;
    const ps = world.getAllPlayers().sort((a, b) => (a.name < b.name ? -1 : 1));
    if (!ps.length) return;
    let i = ps.findIndex((p) => p.name === turn.name);
    if (turn.waiting) { turn.waiting = false; i = -1; }
    else if (turn.name !== undefined && i + 1 >= ps.length) {
      turn.round++;
      if (handlers.roundEnd.length) { turn.waiting = true; fire("roundEnd"); return; }
      i = -1;
    }
    const p = ps[(i + 1) % ps.length];
    turn.name = p.name;
    for (const fn of handlers.turn) { setCtx(p); tryDo("turn", fn); }
  },
  round() { return turn.round; },
  // --- ボタンメニュー（@minecraft/server-ui を使う） ---
  menu(title, buttons, fns, tries = 0) {
    const p = ctx.player, saved = ctx;
    if (!p) return;
    const f = new ActionFormData().title(String(title));
    buttons.forEach((b) => f.button(String(b)));
    f.show(p).then((r) => {
      if (r.canceled) {
        // とじられたら、少しまってもう一度出す
        if (tries < 10) system.runTimeout(() => { ctx = saved; kobo.menu(title, buttons, fns, tries + 1); }, 20);
        return;
      }
      ctx = saved;
      tryDo("menu", fns[r.selection] ?? (() => {}));
    }).catch((e) => console.warn("[アドオン工房] menu: " + e));
  },
  ask(text, yes, no) {
    const p = ctx.player, saved = ctx;
    if (!p) return;
    new ActionFormData().title("しつもん").body(String(text)).button("はい").button("いいえ")
      .show(p).then((r) => { ctx = saved; tryDo("ask", !r.canceled && r.selection === 0 ? yes : no); })
      .catch((e) => console.warn("[アドオン工房] ask: " + e));
  },
  placeAt(name, id, x, y, z) {
    tryDo("placeAt", () => {
      const at = places()[name];
      if (at) overworld().getBlock({ x: at.x + Math.round(Number(x)), y: at.y + Math.round(Number(y)), z: at.z + Math.round(Number(z)) })?.setType(id);
    });
  },
  // --- 場所 ---
  setPlace(name, dx, dy, dz) {
    tryDo("setPlace", () => {
      const pl = places();
      pl[name] = here(dx, dy, dz);
      world.setDynamicProperty("kobo_places", JSON.stringify(pl));
    });
  },
  hasPlace(name) { return places()[name] !== undefined; },
  fill(id, x1, y1, z1, x2, y2, z2) {
    tryDo("fill", () => {
      const a = here(x1, y1, z1), b = here(x2, y2, z2);
      ctx.dim?.runCommand(\`fill \${a.x} \${a.y} \${a.z} \${b.x} \${b.y} \${b.z} \${id}\`);
    });
  },
  floorAt(name, id, size) {
    tryDo("floorAt", () => {
      const at = places()[name];
      if (!at) return;
      const r = Math.floor(size / 2), d = overworld();
      d.runCommand(\`fill \${at.x - r} \${at.y} \${at.z - r} \${at.x + r} \${at.y + 5} \${at.z + r} air\`);
      d.runCommand(\`fill \${at.x - r} \${at.y - 1} \${at.z - r} \${at.x + r} \${at.y - 1} \${at.z + r} \${id}\`);
    });
  },
  warpFace(name, look) {
    tryDo("warpFace", () => {
      const pl = places(), at = pl[name], to = pl[look];
      if (at && ctx.player) ctx.player.teleport({ x: at.x + 0.5, y: at.y + 1, z: at.z + 0.5 }, { dimension: overworld(), facingLocation: to ? { x: to.x + 0.5, y: to.y + 1.5, z: to.z + 0.5 } : undefined });
    });
  },
  warp(name) {
    tryDo("warp", () => {
      const at = places()[name];
      if (at && ctx.player) ctx.player.teleport({ x: at.x + 0.5, y: at.y + 1, z: at.z + 0.5 }, { dimension: overworld() });
    });
  },
};
// ===== ここから下が、あなたのブロックから作られたプログラム =====

`;

/** ブロックから作った部分だけを返す（画面のコード表示用） */
export function generateUserCode(ws: Blockly.Workspace): string {
  const g = javascriptGenerator;
  g.init(ws);
  let code = "";
  for (const block of ws.getTopBlocks(true)) {
    // イベントとマイブロック以外の「ばらばらのブロック」は動かさない
    if (EVENT_TYPES.includes(block.type) || block.type.startsWith("procedures_def")) {
      const c = g.blockToCode(block);
      code += Array.isArray(c) ? c[0] : c;
    }
  }
  return g.finish(code).trim() + "\n";
}

export const UI_IMPORT = `import { ActionFormData } from "@minecraft/server-ui";\n`;

/** ボタンメニューを使うときだけ、@minecraft/server-ui を読みこむ */
export function generateMainJs(ws: Blockly.Workspace): string {
  const user = generateUserCode(ws);
  const usesUi = /kobo\.(menu|ask)\(/.test(user);
  return (usesUi ? UI_IMPORT : "") + PRELUDE + user;
}
