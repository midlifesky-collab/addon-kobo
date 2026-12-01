// ワークスペースのブロックから、マイクラで動くJavaScript（main.js）を作る
import * as Blockly from "blockly";
import { javascriptGenerator } from "blockly/javascript";
import { EVENT_TYPES } from "./blocks";

// どの作品にも入る「お手伝い関数」。ブロック1つ = 関数1つ になっている
export const PRELUDE = `import { world, system, ItemStack, DisplaySlotId } from "@minecraft/server";

// ===== アドオン工房のお手伝い関数（自動で入ります） =====
// ctx = いま動いているブロックにとっての「じぶん」「あいて」「場所」
let ctx = { player: undefined, other: undefined, dim: undefined, loc: undefined, atPlayer: false };

function setCtx(player, dim, loc, other) {
  ctx = { player, other, dim: dim ?? player?.dimension, loc: loc ?? player?.location, atPlayer: !loc };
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
  setCtx(isPlayer(other) ? other : undefined, dim, loc);
}

function tryDo(name, fn) {
  try { fn(); } catch (e) { console.warn("[アドオン工房] " + name + ": " + e); }
}

const here = (dx = 0, dy = 0, dz = 0) => ({
  x: Math.floor(ctx.loc.x) + dx, y: Math.floor(ctx.loc.y) + dy, z: Math.floor(ctx.loc.z) + dz,
});

// ----- ゲームのしくみ -----
const game = { running: false, timeLeft: 0, timer: undefined };
const handlers = { start: [], end: [], timeup: [] };
const enterWatch = [];  // [場所名, 関数, 中にいる人]
const belowWatch = [];  // [場所名, 何ブロック下, 関数, 下にいる人]
const placeBreak = [];  // [場所名, 関数]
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
const TEAMS = ["red", "blue", "oni", "runner"];
const playersOf = (team) =>
  world.getAllPlayers().filter((p) => team === "all" || p.hasTag(teamTag(team)));
const samePos = (a, b) =>
  a && b && Math.floor(a.x) === b.x && Math.floor(a.y) === b.y && Math.floor(a.z) === b.z;

// 場所に入った・落ちた を見はる（0.2秒ごと）
system.runInterval(() => {
  if (!enterWatch.length && !belowWatch.length) return;
  const pl = places();
  for (const p of world.getAllPlayers()) {
    const l = p.location;
    for (const w of enterWatch) {
      const at = pl[w[0]];
      const inside = at && Math.abs(l.x - at.x - 0.5) < 2 && Math.abs(l.z - at.z - 0.5) < 2 && Math.abs(l.y - at.y) < 3;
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
  },
  isTeam(team) { return team === "all" || (ctx.player?.hasTag(teamTag(team)) ?? false); },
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
  // --- 場所 ---
  setPlace(name, dx, dy, dz) {
    tryDo("setPlace", () => {
      const pl = places();
      pl[name] = here(dx, dy, dz);
      world.setDynamicProperty("kobo_places", JSON.stringify(pl));
    });
  },
  hasPlace(name) { return places()[name] !== undefined; },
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

export function generateMainJs(ws: Blockly.Workspace): string {
  return PRELUDE + generateUserCode(ws);
}
