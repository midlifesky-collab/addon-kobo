// アドオン工房のオリジナルブロックと、ブロック → JavaScript の変換ルール
import * as Blockly from "blockly";
import { javascriptGenerator, Order } from "blockly/javascript";
import {
  VANILLA_ITEMS, VANILLA_BLOCKS, VANILLA_MOBS, EFFECTS, SOUNDS, PARTICLES, WEATHERS, TIMES,
  type Option,
} from "./catalog";

// 自分で作ったアイテム・ブロック・モブを、メニューに出すための関数（main.tsが中身を入れる）
export const custom = {
  items: (): Option[] => [],
  blocks: (): Option[] => [],
  mobs: (): Option[] => [],
};

const star = (opts: Option[]): Option[] => opts.map(([n, id]) => [`★${n}`, id]);
const itemMenu = () => [...star(custom.items()), ...VANILLA_ITEMS];
const blockMenu = () => [...star(custom.blocks()), ...VANILLA_BLOCKS];
const mobMenu = () => [...star(custom.mobs()), ...VANILLA_MOBS];
const giveMenu = () => [...star(custom.items()), ...star(custom.blocks()), ...VANILLA_ITEMS, ...VANILLA_BLOCKS.slice(0, 9)];

export const COLORS = {
  event: "#FFAB19",
  action: "#4C97FF",
  world: "#59C059",
  player: "#9966FF",
};

type Def = Record<string, unknown>;
const defs: Record<string, Def> = {};

function eventBlock(type: string, message: string, args: Def[]) {
  defs[type] = {
    message0: message,
    args0: args,
    message1: "%1",
    args1: [{ type: "input_statement", name: "DO" }],
    colour: COLORS.event,
    tooltip: "このできごとが起きたら、中のブロックが動きます",
  };
}

function actionBlock(type: string, message: string, args: Def[], colour = COLORS.action, tooltip = "") {
  defs[type] = { message0: message, args0: args, previousStatement: null, nextStatement: null, colour, tooltip };
}

function valueBlock(type: string, message: string, output: string, colour = COLORS.player) {
  defs[type] = { message0: message, output, colour };
}

const dd = (name: string, options: unknown) => ({ type: "field_dropdown", name, options });
const num = (name: string) => ({ type: "input_value", name, check: "Number" });
const val = (name: string) => ({ type: "input_value", name });
const fnum = (name: string, value: number, min?: number, max?: number) => ({ type: "field_number", name, value, min, max });

// ---- できごと（イベント） ----
eventBlock("ev_join", "プレイヤーがワールドに来たとき", []);
eventBlock("ev_item_use", "%1 を使ったとき", [dd("ID", itemMenu)]);
eventBlock("ev_block_break", "%1 をこわしたとき", [dd("ID", blockMenu)]);
eventBlock("ev_block_place", "%1 を置いたとき", [dd("ID", blockMenu)]);
eventBlock("ev_block_touch", "%1 をさわったとき", [dd("ID", blockMenu)]);
eventBlock("ev_mob_die", "%1 をたおしたとき", [dd("ID", mobMenu)]);
eventBlock("ev_mob_hit", "%1 をたたいたとき", [dd("ID", mobMenu)]);
eventBlock("ev_interval", "%1 秒ごとに（みんなに）", [fnum("SEC", 5, 0.1)]);

// ---- うごき（アクション） ----
actionBlock("act_message", "みんなにメッセージ %1", [val("TEXT")]);
actionBlock("act_say", "じぶんだけにメッセージ %1", [val("TEXT")]);
actionBlock("act_title", "画面に大きく %1 を出す", [val("TEXT")]);
actionBlock("act_sound", "音 %1 を鳴らす", [dd("ID", SOUNDS)]);
actionBlock("act_particle", "%1 を出す", [dd("ID", PARTICLES)]);
actionBlock("act_wait", "%1 秒まってから %2 %3", [num("SEC"), { type: "input_dummy" }, { type: "input_statement", name: "DO" }], COLORS.action, "まってから中のブロックを動かします");

// ---- せかい ----
actionBlock("act_explode", "ばくはつ！ 大きさ %1", [num("POWER")], COLORS.world);
actionBlock("act_lightning", "かみなりを落とす", [], COLORS.world);
actionBlock("act_spawn", "%1 を %2 ひき出す", [dd("ID", mobMenu), num("N")], COLORS.world);
actionBlock("act_place", "%1 を置く  よこ %2 うえ %3 おく %4", [dd("ID", blockMenu), fnum("X", 0), fnum("Y", 0), fnum("Z", 1)], COLORS.world, "いる場所からの位置にブロックを置きます");
actionBlock("act_room", "%1 で 大きさ %2 のへやをつくる", [dd("ID", blockMenu), fnum("SIZE", 5, 3, 31)], COLORS.world, "まわりにかべと天井をつくります");
actionBlock("act_weather", "天気を %1 にする", [dd("ID", WEATHERS)], COLORS.world);
actionBlock("act_time", "時間を %1 にする", [dd("ID", TIMES)], COLORS.world);
actionBlock("act_command", "コマンド / %1", [{ type: "field_input", name: "CMD", text: "say こんにちは" }], COLORS.world, "マイクラのコマンドをそのまま実行します（上級者向け）");

// ---- プレイヤー ----
actionBlock("act_give", "%1 を %2 こもらう", [dd("ID", giveMenu), num("N")], COLORS.player);
actionBlock("act_effect", "%1 になる  %2 秒  つよさ %3", [dd("ID", EFFECTS), num("SEC"), fnum("AMP", 1, 1, 5)], COLORS.player);
actionBlock("act_jump", "上に %1 ブロック とぶ", [num("N")], COLORS.player);
valueBlock("val_name", "プレイヤーの名前", "String");
valueBlock("val_sneak", "しゃがんでいる？", "Boolean");
valueBlock("val_height", "いまの高さ", "Number");
valueBlock("val_count", "プレイヤーの人数", "Number");

export function registerBlocks() {
  for (const [type, def] of Object.entries(defs)) {
    Blockly.Blocks[type] = {
      init(this: Blockly.Block) {
        this.jsonInit(def);
      },
    };
  }
  registerGenerators();
}

// ---------------- ブロック → JavaScript ----------------
const q = (s: string) => JSON.stringify(s);

function registerGenerators() {
  const g = javascriptGenerator;
  const v = (b: Blockly.Block, name: string, fallback: string) =>
    g.valueToCode(b, name, Order.NONE) || fallback;
  const body = (b: Blockly.Block) => g.statementToCode(b, "DO");
  const id = (b: Blockly.Block) => q(b.getFieldValue("ID"));

  // できごと
  g.forBlock["ev_join"] = (b) =>
    `world.afterEvents.playerSpawn.subscribe((ev) => {\n  if (!ev.initialSpawn) return;\n  setCtx(ev.player);\n${body(b)}});\n\n`;
  g.forBlock["ev_item_use"] = (b) =>
    `world.afterEvents.itemUse.subscribe((ev) => {\n  if (ev.itemStack.typeId !== ${id(b)}) return;\n  setCtx(ev.source);\n${body(b)}});\n\n`;
  g.forBlock["ev_block_break"] = (b) =>
    `world.afterEvents.playerBreakBlock.subscribe((ev) => {\n  if (ev.brokenBlockPermutation.type.id !== ${id(b)}) return;\n  setCtx(ev.player, ev.dimension, ev.block.location);\n${body(b)}});\n\n`;
  g.forBlock["ev_block_place"] = (b) =>
    `world.afterEvents.playerPlaceBlock.subscribe((ev) => {\n  if (ev.block.typeId !== ${id(b)}) return;\n  setCtx(ev.player, ev.dimension, ev.block.location);\n${body(b)}});\n\n`;
  g.forBlock["ev_block_touch"] = (b) =>
    `world.afterEvents.playerInteractWithBlock.subscribe((ev) => {\n  if (ev.block.typeId !== ${id(b)}) return;\n  setCtx(ev.player, ev.block.dimension, ev.block.location);\n${body(b)}});\n\n`;
  g.forBlock["ev_mob_die"] = (b) =>
    `world.afterEvents.entityDie.subscribe((ev) => {\n  if (ev.deadEntity.typeId !== ${id(b)}) return;\n  setEntityCtx(ev.deadEntity, ev.damageSource.damagingEntity);\n${body(b)}});\n\n`;
  g.forBlock["ev_mob_hit"] = (b) =>
    `world.afterEvents.entityHitEntity.subscribe((ev) => {\n  if (ev.hitEntity.typeId !== ${id(b)}) return;\n  setEntityCtx(ev.hitEntity, ev.damagingEntity);\n${body(b)}});\n\n`;
  g.forBlock["ev_interval"] = (b) => {
    const ticks = Math.max(1, Math.round(Number(b.getFieldValue("SEC")) * 20));
    const inner = g.prefixLines(body(b), g.INDENT);
    return `system.runInterval(() => {\n  for (const p of world.getAllPlayers()) {\n    setCtx(p);\n${inner}  }\n}, ${ticks});\n\n`;
  };

  // うごき
  g.forBlock["act_message"] = (b) => `kobo.message(${v(b, "TEXT", "''")});\n`;
  g.forBlock["act_say"] = (b) => `kobo.say(${v(b, "TEXT", "''")});\n`;
  g.forBlock["act_title"] = (b) => `kobo.title(${v(b, "TEXT", "''")});\n`;
  g.forBlock["act_sound"] = (b) => `kobo.sound(${id(b)});\n`;
  g.forBlock["act_particle"] = (b) => `kobo.particle(${id(b)});\n`;
  g.forBlock["act_wait"] = (b) => `kobo.later(${v(b, "SEC", "1")}, () => {\n${body(b)}});\n`;

  // せかい
  g.forBlock["act_explode"] = (b) => `kobo.explode(${v(b, "POWER", "3")});\n`;
  g.forBlock["act_lightning"] = () => `kobo.lightning();\n`;
  g.forBlock["act_spawn"] = (b) => `kobo.spawn(${id(b)}, ${v(b, "N", "1")});\n`;
  g.forBlock["act_place"] = (b) =>
    `kobo.place(${id(b)}, ${Number(b.getFieldValue("X"))}, ${Number(b.getFieldValue("Y"))}, ${Number(b.getFieldValue("Z"))});\n`;
  g.forBlock["act_room"] = (b) => `kobo.room(${id(b)}, ${Number(b.getFieldValue("SIZE"))});\n`;
  g.forBlock["act_weather"] = (b) => `kobo.command(${q("weather " + b.getFieldValue("ID"))});\n`;
  g.forBlock["act_time"] = (b) => `kobo.command(${q("time set " + b.getFieldValue("ID"))});\n`;
  g.forBlock["act_command"] = (b) => `kobo.command(${q(String(b.getFieldValue("CMD")).replace(/^\//, ""))});\n`;

  // プレイヤー
  g.forBlock["act_give"] = (b) => `kobo.give(${id(b)}, ${v(b, "N", "1")});\n`;
  g.forBlock["act_effect"] = (b) =>
    `kobo.effect(${id(b)}, ${v(b, "SEC", "10")}, ${Number(b.getFieldValue("AMP"))});\n`;
  g.forBlock["act_jump"] = (b) => `kobo.jump(${v(b, "N", "5")});\n`;
  g.forBlock["val_name"] = () => ["kobo.playerName()", Order.FUNCTION_CALL];
  g.forBlock["val_sneak"] = () => ["kobo.sneaking()", Order.FUNCTION_CALL];
  g.forBlock["val_height"] = () => ["kobo.height()", Order.FUNCTION_CALL];
  g.forBlock["val_count"] = () => ["kobo.playerCount()", Order.FUNCTION_CALL];
}

export const EVENT_TYPES = Object.keys(defs).filter((k) => k.startsWith("ev_"));

// ---------------- ツールボックス（左のブロック一覧） ----------------
const b = (type: string, inputs?: Record<string, unknown>) => ({ kind: "block", type, inputs });
const n = (v: number) => ({ shadow: { type: "math_number", fields: { NUM: v } } });
const t = (v: string) => ({ shadow: { type: "text", fields: { TEXT: v } } });

export const toolbox = {
  kind: "categoryToolbox",
  contents: [
    {
      kind: "category", name: "できごと", colour: COLORS.event,
      contents: EVENT_TYPES.map((x) => b(x)),
    },
    {
      kind: "category", name: "うごき", colour: COLORS.action,
      contents: [
        b("act_message", { TEXT: t("こんにちは！") }),
        b("act_say", { TEXT: t("ひみつだよ") }),
        b("act_title", { TEXT: t("レベルアップ！") }),
        b("act_sound"),
        b("act_particle"),
        b("act_wait", { SEC: n(1) }),
      ],
    },
    {
      kind: "category", name: "せかい", colour: COLORS.world,
      contents: [
        b("act_explode", { POWER: n(3) }),
        b("act_lightning"),
        b("act_spawn", { N: n(1) }),
        b("act_place"),
        b("act_room"),
        b("act_weather"),
        b("act_time"),
        b("act_command"),
      ],
    },
    {
      kind: "category", name: "プレイヤー", colour: COLORS.player,
      contents: [
        b("act_give", { N: n(1) }),
        b("act_effect", { SEC: n(10) }),
        b("act_jump", { N: n(5) }),
        b("val_name"),
        b("val_sneak"),
        b("val_height"),
        b("val_count"),
      ],
    },
    {
      kind: "category", name: "せいぎょ", colour: "#FFAB19",
      contents: [
        b("controls_repeat_ext", { TIMES: n(3) }),
        b("controls_if"),
        { kind: "block", type: "controls_if", extraState: { hasElse: true } },
        b("controls_whileUntil"),
        b("logic_compare"),
        b("logic_operation"),
        b("logic_negate"),
        b("logic_boolean"),
      ],
    },
    {
      kind: "category", name: "けいさん", colour: "#59C059",
      contents: [
        b("math_number"),
        b("math_arithmetic", { A: n(1), B: n(1) }),
        b("math_random_int", { FROM: n(1), TO: n(10) }),
        b("text"),
        b("text_join"),
      ],
    },
    { kind: "category", name: "へんすう", colour: "#FF8C1A", custom: "VARIABLE" },
    { kind: "category", name: "マイブロック", colour: "#FF6680", custom: "PROCEDURE" },
  ],
};
