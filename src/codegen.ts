// ワークスペースのブロックから、マイクラで動くJavaScript（main.js）を作る
import * as Blockly from "blockly";
import { javascriptGenerator } from "blockly/javascript";
import { EVENT_TYPES } from "./blocks";

// どの作品にも入る「お手伝い関数」。ブロック1つ = 関数1つ になっている
export const PRELUDE = `import { world, system, ItemStack } from "@minecraft/server";

// ===== アドオン工房のお手伝い関数（自動で入ります） =====
let ctx = { player: undefined, dim: undefined, loc: undefined, atPlayer: false };

function setCtx(player, dim, loc) {
  ctx = { player, dim: dim ?? player?.dimension, loc: loc ?? player?.location, atPlayer: !loc };
}

// プレイヤーの場所で起きることは、目の前（dist ブロック先）で起こす（自分がまきこまれないように）
function aim(dist) {
  const p = ctx.player;
  if (!ctx.atPlayer || !p) return ctx.loc;
  const d = p.getViewDirection();
  return { x: p.location.x + d.x * dist, y: p.location.y, z: p.location.z + d.z * dist };
}

function setEntityCtx(entity, other) {
  const player = other?.typeId === "minecraft:player" ? other : undefined;
  let dim, loc;
  try { dim = entity.dimension; loc = entity.location; } catch { /* もういないモブ */ }
  setCtx(player, dim, loc);
}

function tryDo(name, fn) {
  try { fn(); } catch (e) { console.warn("[アドオン工房] " + name + ": " + e); }
}

const here = (dx = 0, dy = 0, dz = 0) => ({
  x: Math.floor(ctx.loc.x) + dx, y: Math.floor(ctx.loc.y) + dy, z: Math.floor(ctx.loc.z) + dz,
});

const kobo = {
  message(t) { tryDo("message", () => world.sendMessage(String(t))); },
  say(t) { tryDo("say", () => ctx.player?.sendMessage(String(t))); },
  title(t) { tryDo("title", () => ctx.player?.onScreenDisplay.setTitle(String(t))); },
  sound(id) {
    tryDo("sound", () => ctx.player ? ctx.player.playSound(id) : ctx.dim?.playSound(id, ctx.loc));
  },
  particle(id) { tryDo("particle", () => ctx.dim?.spawnParticle(id, { x: ctx.loc.x, y: ctx.loc.y + 1, z: ctx.loc.z })); },
  later(sec, fn) {
    const saved = ctx;
    system.runTimeout(() => { ctx = saved; fn(); }, Math.max(1, Math.round(Number(sec) * 20)));
  },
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
  room(id, size) {
    tryDo("room", () => {
      const r = Math.floor(size / 2), a = here(-r, -1, -r), b = here(r, size - 2, r);
      ctx.dim?.runCommand(\`fill \${a.x} \${a.y} \${a.z} \${b.x} \${b.y} \${b.z} \${id} hollow\`);
    });
  },
  command(c) { tryDo("command", () => (ctx.dim ?? world.getDimension("overworld")).runCommand(String(c))); },
  give(id, n) {
    tryDo("give", () => {
      const inv = ctx.player?.getComponent("minecraft:inventory")?.container;
      for (let i = 0; i < Math.min(Number(n), 64); i++) inv?.addItem(new ItemStack(id, 1));
    });
  },
  effect(id, sec, amp) {
    tryDo("effect", () => ctx.player?.addEffect(id, Math.round(Number(sec) * 20), { amplifier: Math.max(0, amp - 1), showParticles: true }));
  },
  jump(n) {
    tryDo("jump", () => { const p = ctx.player; p?.teleport({ x: p.location.x, y: p.location.y + Number(n), z: p.location.z }); });
  },
  playerName() { return ctx.player?.name ?? ""; },
  sneaking() { return ctx.player?.isSneaking ?? false; },
  height() { return Math.floor(ctx.loc?.y ?? 0); },
  playerCount() { return world.getAllPlayers().length; },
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
