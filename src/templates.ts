// ゲームのお手本（テンプレート）。選ぶとブロックと素材がセットで入る
import {
  type KoboProject, type KoboElement, sampleProject, drawFromRows, uuid,
} from "./project";

type B = Record<string, unknown>;

// ---- ブロックを組み立てるための小さな道具 ----
const txt = (s: string) => ({ shadow: { type: "text", fields: { TEXT: s } } });
const numb = (n: number) => ({ shadow: { type: "math_number", fields: { NUM: n } } });
const blk = (type: string, fields?: B, inputs?: B): B => ({ type, ...(fields && { fields }), ...(inputs && { inputs }) });

/** ブロックを上から順につなげる */
function chain(blocks: B[]): B | undefined {
  if (!blocks.length) return undefined;
  const [first, ...rest] = blocks;
  const next = chain(rest);
  return next ? { ...first, next: { block: next } } : first;
}

/** 中にブロックを入れられるブロック（できごと・まってから・ひとりひとりに など） */
const withBody = (b: B, body: B[]): B => ({ ...b, inputs: { ...(b.inputs as B), DO: { block: chain(body) } } });

/** できごとブロック（コメント付き） */
function ev(type: string, x: number, y: number, fields: B | undefined, body: B[], comment?: string): B {
  const b = withBody({ ...blk(type, fields), x, y }, body);
  if (comment) b.icons = { comment: { text: comment, pinned: false, height: 80, width: 260 } };
  return b;
}

/** もし〜なら（elseIfs: [条件, 中身][], 最後に「でなければ」） */
function ifBlock(branches: [B, B[]][], elseBody?: B[]): B {
  const inputs: B = {};
  branches.forEach(([cond, body], i) => {
    inputs[`IF${i}`] = { block: cond };
    inputs[`DO${i}`] = { block: chain(body) };
  });
  const extraState: B = {};
  if (branches.length > 1) extraState.elseIfCount = branches.length - 1;
  if (elseBody) {
    extraState.hasElse = true;
    inputs.ELSE = { block: chain(elseBody) };
  }
  return { type: "controls_if", ...(Object.keys(extraState).length && { extraState }), inputs };
}

const not = (b: B): B => blk("logic_negate", undefined, { BOOL: { block: b } });
const compare = (op: "EQ" | "LT" | "GT", a: B, b: B): B =>
  blk("logic_compare", { OP: op }, { A: { block: a }, B: { block: b } });
const num = (n: number): B => blk("math_number", { NUM: n });
const getVar = (id: string): B => blk("variables_get", { VAR: { id } });
const changeVar = (id: string, n: number): B => blk("math_change", { VAR: { id } }, { DELTA: numb(n) });
const randomInt = (from: number, to: number): B => blk("math_random_int", undefined, { FROM: numb(from), TO: numb(to) });
const join = (...parts: B[]): B => ({
  type: "text_join",
  extraState: { itemCount: parts.length },
  inputs: Object.fromEntries(parts.map((p, i) => [`ADD${i}`, { block: p }])),
});
const text = (s: string): B => blk("text", { TEXT: s });

const workspace = (blocks: B[], variables: { name: string; id: string }[] = []) => ({
  blocks: { languageVersion: 0, blocks },
  ...(variables.length && { variables }),
});

const newProject = (title: string, elements: KoboElement[], ws: object): KoboProject => ({
  title,
  namespace: "kobo",
  uuids: { bp: uuid(), rp: uuid(), data: uuid(), script: uuid(), res: uuid() },
  version: 0,
  elements,
  workspace: ws,
});

// ---- 絵 ----
const SPONGE_SWORD = drawFromRows(
  [
    "..............aa",
    ".............abb",
    "............abba",
    "...........abba.",
    "..........abba..",
    ".........abba...",
    "........abba....",
    ".......abba.....",
    "......abba......",
    "..c..abba.......",
    "..ccabba........",
    "...ccba.........",
    "...dcc..........",
    "..ddd.cc........",
    ".ddd............",
    ".dd.............",
  ],
  { a: "#c99a1e", b: "#ffe066", c: "#3fa9f5", d: "#6d4c41" },
);

const START_FLAG = drawFromRows(
  [
    "................",
    "..aa............",
    "..abbbbbbbb.....",
    "..abbbwbbbbb....",
    "..abbwwwbbbbb...",
    "..abbbwbbbbb....",
    "..abbbbbbbb.....",
    "..abbbbbbb......",
    "..a.............",
    "..a.............",
    "..a.............",
    "..a.............",
    "..a.............",
    "..a.............",
    ".aaa............",
    "................",
  ],
  { a: "#6d4c41", b: "#e0284a", w: "#ffffff" },
);

const LUCKY_BLOCK = drawFromRows(
  [
    "aaaaaaaaaaaaaaaa",
    "abbbbbbbbbbbbbba",
    "abcbbbbbbbbbbcba",
    "abbbbbaaaabbbbba",
    "abbbbaabbaabbbba",
    "abbbbbbbbaabbbba",
    "abbbbbbbaabbbbba",
    "abbbbbbaabbbbbba",
    "abbbbbbaabbbbbba",
    "abbbbbbbbbbbbbba",
    "abbbbbbaabbbbbba",
    "abbbbbbaabbbbbba",
    "abbbbbbbbbbbbbba",
    "abcbbbbbbbbbbcba",
    "abbbbbbbbbbbbbba",
    "aaaaaaaaaaaaaaaa",
  ],
  { a: "#b36b00", b: "#ffd23f", c: "#fff3b0" },
);

// ---- 1. はじめてのアドオン ----
function hajimete(): KoboProject {
  const p = sampleProject();
  const ns = p.namespace;
  p.workspace = workspace([
    ev("ev_join", 30, 30, undefined, [
      blk("act_title", undefined, { TEXT: txt("アドオン工房へようこそ！") }),
      blk("act_give", { ID: `${ns}:ruby` }, { N: numb(3) }),
      blk("act_give", { ID: `${ns}:ruby_block` }, { N: numb(2) }),
    ]),
    ev("ev_item_use", 30, 340, { ID: `${ns}:ruby` }, [
      blk("act_lightning"),
      blk("act_sound", { ID: "random.levelup" }),
      blk("act_effect", { ID: "speed", AMP: 2 }, { SEC: numb(10) }),
    ]),
    ev("ev_block_break", 560, 30, { ID: `${ns}:ruby_block` }, [
      blk("act_message", undefined, { TEXT: txt("ひのたまスライムがあらわれた！") }),
      blk("act_spawn", { ID: `${ns}:fire_slime` }, { N: numb(3) }),
    ]),
    ev("ev_mob_die", 560, 340, { ID: `${ns}:fire_slime` }, [
      blk("act_particle", { ID: "minecraft:heart_particle" }),
      blk("act_give", { ID: `${ns}:ruby` }, { N: numb(1) }),
    ]),
  ]);
  return p;
}

// ---- 2. ワンブロック ----
function oneBlock(): KoboProject {
  const lucky = `kobo:lucky_block`;
  const COUNT = "v_count";
  const ws = workspace(
    [
      ev("ev_join", 30, 30, undefined, [
        ifBlock(
          [[not(blk("val_has_place", { PLACE: "ワンブロック" })), [
            blk("act_place", { ID: "minecraft:grass_block", X: 0, Y: 100, Z: 0 }),
            blk("act_set_place", { PLACE: "ワンブロック", X: 0, Y: 100, Z: 0 }),
            blk("act_title", undefined, { TEXT: txt("ワンブロック スタート！") }),
          ]]],
        ),
        blk("act_warp", { PLACE: "ワンブロック" }),
        blk("act_say", undefined, { TEXT: txt("足もとのブロックをこわし続けよう。こわすたびに新しいブロックが出てくるよ！") }),
      ], "はじめて来たときだけ、空の上にブロックを1つ作って「ワンブロック」という場所にします"),

      ev("ev_break_at", 30, 420, { PLACE: "ワンブロック" }, [
        changeVar(COUNT, 1),
        ifBlock(
          [
            [compare("LT", getVar(COUNT), num(20)), [
              blk("act_place_random", { A: "minecraft:grass_block", B: "minecraft:dirt", C: "minecraft:oak_log", D: "minecraft:sand", X: 0, Y: 0, Z: 0 }),
            ]],
            [compare("LT", getVar(COUNT), num(50)), [
              blk("act_place_random", { A: "minecraft:stone", B: "minecraft:coal_ore", C: "minecraft:iron_ore", D: lucky, X: 0, Y: 0, Z: 0 }),
            ]],
          ],
          [blk("act_place_random", { A: "minecraft:diamond_ore", B: "minecraft:gold_ore", C: "minecraft:obsidian", D: lucky, X: 0, Y: 0, Z: 0 })],
        ),
        ifBlock([[compare("EQ", randomInt(1, 8), num(1)), [
          ifBlock([[compare("LT", getVar(COUNT), num(20)), [blk("act_spawn", { ID: "minecraft:chicken" }, { N: numb(1) })]]],
            [blk("act_spawn", { ID: "minecraft:zombie" }, { N: numb(1) })]),
        ]]]),
        ifBlock([[compare("EQ", getVar(COUNT), num(20)), [blk("act_title", undefined, { TEXT: txt("ステージ2 どうくつ") })]]]),
        ifBlock([[compare("EQ", getVar(COUNT), num(50)), [blk("act_title", undefined, { TEXT: txt("ステージ3 たからの山") })]]]),
      ], "こわした数でステージが変わります。数字を変えたり、出てくるブロックを変えて改造しよう"),

      ev("ev_block_break", 640, 30, { ID: lucky }, [
        blk("act_give_random", { A: "minecraft:diamond", B: "minecraft:golden_apple", C: "minecraft:emerald" }, { N: numb(2) }),
        blk("act_particle", { ID: "minecraft:totem_particle" }),
        blk("act_sound", { ID: "random.levelup" }),
      ], "ラッキーブロックをこわすと、ごほうびがもらえます"),

      ev("ev_below", 640, 300, { PLACE: "ワンブロック", N: 5 }, [
        blk("act_say", undefined, { TEXT: txt("落ちちゃった！もどるよ") }),
        blk("act_warp", { PLACE: "ワンブロック" }),
      ], "落ちても、ワンブロックの上にもどれます"),
    ],
    [{ name: "こわした数", id: COUNT }],
  );
  return newProject("ワンブロック", [
    { kind: "block", id: "lucky_block", name: "ラッキーブロック", pixels: LUCKY_BLOCK, block: { seconds: 0.5, light: 8 } },
  ], ws);
}

// ---- 3. チャンバラ ----
function chanbara(): KoboProject {
  const sword = "kobo:sponge_sword";
  const flag = "kobo:start_flag";
  const ws = workspace([
    ev("ev_join", 30, 30, undefined, [
      blk("act_say", undefined, { TEXT: txt("スタートの旗を使うと、チャンバラが始まるよ（2人以上で遊ぼう）") }),
      blk("act_give", { ID: flag }, { N: numb(1) }),
    ]),

    ev("ev_item_use", 30, 230, { ID: flag }, [
      ifBlock([[not(blk("val_running")), [
        blk("act_set_place", { PLACE: "アリーナ", X: 0, Y: 0, Z: 0 }),
        blk("act_floor", { ID: "minecraft:oak_planks", SIZE: 13 }),
        blk("act_game_start"),
      ]]]),
    ], "旗を使った場所が、そのままバトルのステージになります"),

    ev("ev_game_start", 30, 480, undefined, [
      blk("act_point_reset"),
      withBody(blk("act_each", { TEAM: "all" }), [
        blk("act_warp", { PLACE: "アリーナ" }),
        blk("act_clear_inv"),
        blk("act_give", { ID: sword }, { N: numb(1) }),
        blk("act_heal"),
        blk("act_effect", { ID: "resistance", AMP: 5 }, { SEC: numb(999) }),
        blk("act_gamemode", { ID: "adventure" }),
      ]),
      blk("act_time_limit", undefined, { SEC: numb(90) }),
      blk("act_message", undefined, { TEXT: txt("スポンジ刀で相手をたたくと+1ポイント。ステージから落ちたら-1ポイント！") }),
    ], "全員をステージに集めて、刀をくばります。ダメージは受けないので安心"),

    ev("ev_player_hit", 640, 30, undefined, [
      ifBlock([[blk("val_running"), [
        blk("act_point", { WHO: "other" }, { N: numb(1) }),
        blk("act_knockback", undefined, { N: numb(2) }),
        blk("act_sound", { ID: "random.orb" }),
      ]]]),
    ], "じぶん＝たたかれた人、あいて＝たたいた人。たたいた人にポイント、たたかれた人はふっとぶ"),

    ev("ev_below", 640, 290, { PLACE: "アリーナ", N: 3 }, [
      ifBlock([[blk("val_running"), [
        blk("act_point", { WHO: "self" }, { N: numb(-1) }),
        blk("act_message", undefined, { TEXT: { block: join(blk("val_name"), text(" がステージから落ちた！")) } }),
        blk("act_warp", { PLACE: "アリーナ" }),
      ]]]),
    ]),

    ev("ev_time_up", 640, 560, undefined, [
      blk("act_ranking"),
      blk("act_game_end"),
    ]),

    ev("ev_game_end", 640, 720, undefined, [
      blk("act_command", { CMD: "effect @a clear" }),
      withBody(blk("act_each", { TEAM: "all" }), [
        blk("act_gamemode", { ID: "survival" }),
        blk("act_give", { ID: flag }, { N: numb(1) }),
      ]),
      blk("act_message", undefined, { TEXT: txt("もう一度遊ぶときは、スタートの旗を使ってね") }),
    ]),
  ]);
  return newProject("チャンバラ", [
    { kind: "item", id: "sponge_sword", name: "スポンジ刀", pixels: SPONGE_SWORD, item: { stack: 1, glint: false, food: false, handEquipped: true } },
    { kind: "item", id: "start_flag", name: "スタートの旗", pixels: START_FLAG, item: { stack: 1, glint: true, food: false, handEquipped: false } },
  ], ws);
}

export interface Template {
  id: string;
  name: string;
  emoji: string;
  level: string;
  desc: string;
  build: () => KoboProject;
}

export const TEMPLATES: Template[] = [
  { id: "hajimete", name: "はじめてのアドオン", emoji: "💎", level: "★", desc: "かみなりルビーとひのたまスライム。アイテム・ブロック・モブの作り方がわかる", build: hajimete },
  { id: "oneblock", name: "ワンブロック", emoji: "🟩", level: "★", desc: "空の上の1ブロックだけでサバイバル。こわすたびに新しいブロックが出てくる", build: oneBlock },
  { id: "chanbara", name: "チャンバラ", emoji: "⚔️", level: "★★", desc: "スポンジ刀でたたき合うバトル。ポイント・制限時間・ランキングのしくみ入り", build: chanbara },
];
