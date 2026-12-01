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
const setVarTo = (id: string, value: B): B => blk("variables_set", { VAR: { id } }, { VALUE: { block: value } });
const math = (op: "ADD" | "MINUS" | "MULTIPLY" | "DIVIDE", a: B, b: B): B =>
  blk("math_arithmetic", { OP: op }, { A: { block: a }, B: { block: b } });
const and = (a: B, b: B): B => blk("logic_operation", { OP: "AND" }, { A: { block: a }, B: { block: b } });
const pvar = (name: string): B => blk("val_var", { NAME: name });
const isTeam = (team: string): B => blk("val_is_team", { TEAM: team });
const teamCount = (team: string): B => blk("val_team_count", { TEAM: team });
const running = (): B => blk("val_running");
const say = (s: string): B => blk("act_say", undefined, { TEXT: txt(s) });
const title = (s: string): B => blk("act_title", undefined, { TEXT: txt(s) });
const msg = (s: string): B => blk("act_message", undefined, { TEXT: txt(s) });
const msgB = (b: B): B => blk("act_message", undefined, { TEXT: { block: b } });
const titleB = (b: B): B => blk("act_title", undefined, { TEXT: { block: b } });
const each = (team: string, body: B[]): B => withBody(blk("act_each", { TEAM: team }), body);
const fill = (id: string, x1: number, x2: number, y1: number, y2: number, z1: number, z2: number): B =>
  blk("act_fill", { ID: id, X1: x1, X2: x2, Y1: y1, Y2: y2, Z1: z1, Z2: z2 });
const setPlace = (name: string, x: number, y: number, z: number): B => blk("act_set_place", { PLACE: name, X: x, Y: y, Z: z });
const effect = (id: string, sec: number, amp = 1): B => blk("act_effect", { ID: id, AMP: amp }, { SEC: numb(sec) });
const give = (id: string, n = 1): B => blk("act_give", { ID: id }, { N: numb(n) });

/** マイブロック（名前をつけたブロックのまとまり） */
const procDef = (name: string, x: number, y: number, body: B[], comment?: string): B => {
  const b: B = { type: "procedures_defnoreturn", x, y, fields: { NAME: name }, inputs: { STACK: { block: chain(body) } } };
  if (comment) b.icons = { comment: { text: comment, pinned: false, height: 80, width: 260 } };
  return b;
};
const procCall = (name: string): B => ({ type: "procedures_callnoreturn", extraState: { name } });

/** どのゲームでも使う「スタートの旗」 */
const flagItem = (): KoboElement => ({
  kind: "item", id: "start_flag", name: "スタートの旗", pixels: START_FLAG,
  item: { stack: 1, glint: true, food: false, handEquipped: false },
});
const FLAG = "kobo:start_flag";
/** 参加したら旗をもらう・ゲームが終わったら旗を返す（共通） */
const joinWithFlag = (howto: string): B =>
  ev("ev_join", 0, 0, undefined, [say(howto), give(FLAG)]);
const resetAfterGame = (extra: B[] = []): B =>
  ev("ev_game_end", 0, 0, undefined, [
    ...extra,
    blk("act_command", { CMD: "effect @a clear" }),
    each("all", [blk("act_gamemode", { ID: "survival" }), give(FLAG)]),
    msg("もう一度遊ぶときは、スタートの旗を使ってね"),
  ]);
const prepare = (): B[] => [blk("act_clear_inv"), blk("act_heal"), effect("resistance", 999, 5), blk("act_gamemode", { ID: "adventure" })];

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


const BALL = drawFromRows(
  [
    "aaaaaaaaaaaaaaaa",
    "awwwwwwwwwwwwwwa",
    "awwwwwkkkwwwwwwa",
    "awwwwkkkkkwwwwwa",
    "awwwwkkkkkwwwwwa",
    "awkwwwkkkwwwwkwa",
    "akkwwwwwwwwwwkka",
    "akkwwwwwwwwwwkka",
    "awwwwwwwwwwwwwwa",
    "awwwwkkwwwkkwwwa",
    "awwwkkkkwkkkkwwa",
    "awwwkkkkwkkkkwwa",
    "awwwwkkwwwkkwwwa",
    "awwwwwwwwwwwwwwa",
    "awwwwwwwwwwwwwwa",
    "aaaaaaaaaaaaaaaa",
  ],
  { a: "#9e9e9e", w: "#ffffff", k: "#23243a" },
);

const SPEED_PANEL = drawFromRows(
  [
    "aaaaaaaaaaaaaaaa",
    "abbbbbbbbbbbbbba",
    "abbbbbbcbbbbbbba",
    "abbbbbcccbbbbbba",
    "abbbbcccccbbbbba",
    "abbbcccccccbbbba",
    "abbbbbbcbbbbbbba",
    "abbbbbcccbbbbbba",
    "abbbbcccccbbbbba",
    "abbbcccccccbbbba",
    "abbbbbbcbbbbbbba",
    "abbbbbbcbbbbbbba",
    "abbbbbbcbbbbbbba",
    "abbbbbbbbbbbbbba",
    "abbbbbbbbbbbbbba",
    "aaaaaaaaaaaaaaaa",
  ],
  { a: "#0d47a1", b: "#3fa9f5", c: "#ffd23f" },
);

// ---- 4. ブロックかくれんぼ ----
function hideAndSeek(): KoboProject {
  const R = "v_r";
  const ws = workspace([
    joinWithFlag("スタートの旗を使うと、ブロックかくれんぼが始まるよ（3人以上がおすすめ）"),
    ev("ev_item_use", 0, 0, { ID: FLAG }, [
      ifBlock([[not(running()), [setPlace("かくれんぼ", 0, 0, 0), blk("act_game_start")]]]),
    ], "旗を使った場所に、みんなが集まってスタートします。まわりの地形をそのまま使います"),
    ev("ev_game_start", 0, 0, undefined, [
      blk("act_pick_oni", { N: 1 }),
      each("all", [blk("act_warp", { PLACE: "かくれんぼ" }), ...prepare()]),
      each("oni", [
        title("あなたは鬼！"),
        say("20秒後に動けるようになるよ。ブロックに化けた人をたたいて見つけよう"),
        effect("blindness", 20), effect("slowness", 20, 5),
      ]),
      each("runner", [
        title("ブロックに化けてかくれよう！"),
        say("止まって2秒たつと、ブロックがマスにぴったり合うよ"),
        setVarTo(R, randomInt(1, 4)),
        ifBlock([
          [compare("EQ", getVar(R), num(1)), [blk("act_disguise", { ID: "kobo_d:disguise_stone" })]],
          [compare("EQ", getVar(R), num(2)), [blk("act_disguise", { ID: "kobo_d:disguise_planks" })]],
          [compare("EQ", getVar(R), num(3)), [blk("act_disguise", { ID: "kobo_d:disguise_hay" })]],
        ], [blk("act_disguise", { ID: "kobo_d:disguise_bookshelf" })]),
      ]),
      blk("act_point_reset"),
      blk("act_time_limit", undefined, { SEC: numb(180) }),
    ], "鬼を1人決めて、ほかの人はランダムなブロックに化けます"),
    procDef("見つかった", 0, 0, [
      ifBlock([[and(running(), and(isTeam("runner"), blk("val_other_is_team", { TEAM: "oni" }))), [
        blk("act_point", { WHO: "other" }, { N: numb(1) }),
        blk("act_undisguise"),
        blk("act_set_team", { TEAM: "oni" }),
        title("見つかった！"),
        say("こんどは鬼になって、ほかの人を探そう"),
        msgB(join(blk("val_name"), text(" が見つかった！ のこり "), teamCount("runner"), text(" 人"))),
        ifBlock([[compare("EQ", teamCount("runner"), num(0)), [msg("ぜんいん見つかった！ 鬼の勝ち！"), blk("act_ranking"), blk("act_game_end")]]]),
      ]]]),
    ], "マイブロック：見つかったときのしくみを1つにまとめて、2か所から使っています"),
    ev("ev_found", 0, 0, undefined, [procCall("見つかった")], "化けたブロックをたたかれたとき"),
    ev("ev_player_hit", 0, 0, undefined, [procCall("見つかった")], "動いているときに、体をたたかれたとき"),
    ev("ev_time_up", 0, 0, undefined, [
      msg("時間切れ！ にげきった人の勝ち！"),
      each("runner", [blk("act_point", { WHO: "self" }, { N: numb(3) })]),
      blk("act_ranking"),
      blk("act_game_end"),
    ]),
    resetAfterGame([each("all", [blk("act_undisguise")])]),
  ], [{ name: "ランダム", id: R }]);
  return newProject("ブロックかくれんぼ", [flagItem()], ws);
}

// ---- 5. ふっとばしバトル ----
function smashBattle(): KoboProject {
  const ws = workspace([
    joinWithFlag("スタートの旗を使うと、ふっとばしバトルが始まるよ（2人以上で遊ぼう）"),
    ev("ev_item_use", 0, 0, { ID: FLAG }, [
      ifBlock([[not(running()), [
        setPlace("バトル", 0, 30, 0),
        blk("act_floor_at", { PLACE: "バトル", ID: "minecraft:stone", SIZE: 15 }),
        blk("act_game_start"),
      ]]]),
    ], "空の上（30ブロック上）に、バトルのステージをつくります"),
    ev("ev_game_start", 0, 0, undefined, [
      each("all", [
        blk("act_set_team", { TEAM: "runner" }),
        blk("act_var_set", { WHO: "self", NAME: "ダメージ" }, { N: numb(0) }),
        blk("act_var_set", { WHO: "self", NAME: "ストック" }, { N: numb(3) }),
        blk("act_warp", { PLACE: "バトル" }),
        ...prepare(),
      ]),
      msg("たたかれるほどダメージ%がふえて、遠くまでふっとぶ！ ステージから3回落ちたらアウト"),
      blk("act_time_limit", undefined, { SEC: numb(180) }),
    ], "ストックは3。ダメージ%は0からスタート"),
    ev("ev_player_hit", 0, 0, undefined, [
      ifBlock([[and(running(), isTeam("runner")), [
        blk("act_var_add", { WHO: "self", NAME: "ダメージ" }, { N: { block: randomInt(6, 12) } }),
        blk("act_knockback", undefined, { N: { block: math("ADD", num(0.5), math("DIVIDE", pvar("ダメージ"), num(25))) } }),
        blk("act_actionbar", undefined, { TEXT: { block: join(text("ダメージ "), pvar("ダメージ"), text("%")) } }),
        blk("act_sound", { ID: "random.orb" }),
      ]]]),
    ], "ふっとぶ強さ ＝ 0.5 ＋ ダメージ÷25。数字を変えると、ふっとび方が変わるよ"),
    ev("ev_below", 0, 0, { PLACE: "バトル", N: 6 }, [
      ifBlock([[and(running(), isTeam("runner")), [
        blk("act_var_add", { WHO: "self", NAME: "ストック" }, { N: numb(-1) }),
        blk("act_var_set", { WHO: "self", NAME: "ダメージ" }, { N: numb(0) }),
        ifBlock([[compare("LT", pvar("ストック"), num(1)), [
          blk("act_set_team", { TEAM: "out" }),
          blk("act_gamemode", { ID: "spectator" }),
          msgB(join(blk("val_name"), text(" はアウト！"))),
          ifBlock([[compare("LT", teamCount("runner"), num(2)), [blk("act_game_end")]]]),
        ]]], [
          blk("act_warp", { PLACE: "バトル" }),
          msgB(join(blk("val_name"), text(" が落ちた！ のこりストック "), pvar("ストック"))),
        ]),
      ]]]),
    ], "落ちたらストックが1へる。0になったらアウトで、見るだけモードになります"),
    ev("ev_time_up", 0, 0, undefined, [msg("時間切れ！"), blk("act_game_end")]),
    resetAfterGame([
      each("runner", [msgB(join(text("優勝は "), blk("val_name"), text("！ のこりストック "), pvar("ストック")))]),
      each("all", [titleB(text("ゲームセット！")), blk("act_warp", { PLACE: "バトル" })]),
    ]),
  ]);
  return newProject("ふっとばしバトル", [flagItem()], ws);
}

// ---- 6. ダッシュレース ----
function dashRace(): KoboProject {
  const panel = "kobo:speed_panel";
  const GOALS = "v_goals";
  const lap = (from: number, to: number, place: string): B =>
    ev("ev_enter", 0, 0, { PLACE: place }, [
      ifBlock([[and(running(), compare("EQ", pvar("チェックポイント"), num(from))), [
        blk("act_var_set", { WHO: "self", NAME: "チェックポイント" }, { N: numb(to) }),
        blk("act_sound", { ID: "random.orb" }),
      ]]]),
    ]);
  const ws = workspace([
    joinWithFlag("スタートの旗を使うと、ダッシュレースのコースができてスタートするよ"),
    ev("ev_item_use", 0, 0, { ID: FLAG }, [
      ifBlock([[not(running()), [
        fill("minecraft:air", -16, 16, 0, 5, -2, 18),
        fill("minecraft:gray_concrete", -16, 16, -1, -1, -2, 18),
        fill("minecraft:oak_leaves", -10, 10, 0, 1, 4, 12),
        fill("minecraft:glass", -16, 16, 0, 1, -2, -2),
        fill("minecraft:glass", -16, 16, 0, 1, 18, 18),
        fill("minecraft:glass", -16, -16, 0, 1, -2, 18),
        fill("minecraft:glass", 16, 16, 0, 1, -2, 18),
        blk("act_place", { ID: panel, X: 6, Y: -1, Z: 1 }),
        blk("act_place", { ID: panel, X: 13, Y: -1, Z: 12 }),
        blk("act_place", { ID: panel, X: -6, Y: -1, Z: 15 }),
        blk("act_place", { ID: panel, X: -13, Y: -1, Z: 4 }),
        setPlace("スタート", 0, 0, 1),
        setPlace("チェック1", 13, 0, 8),
        setPlace("チェック2", 0, 0, 15),
        setPlace("チェック3", -13, 0, 8),
        blk("act_game_start"),
      ]]]),
    ], "旗を使った場所に、ドーナツ形のコースを自動でつくります（右回り）"),
    ev("ev_game_start", 0, 0, undefined, [
      setVarTo(GOALS, num(0)),
      blk("act_point_reset"),
      each("all", [
        blk("act_set_team", { TEAM: "runner" }),
        blk("act_var_set", { WHO: "self", NAME: "チェックポイント" }, { N: numb(0) }),
        blk("act_var_set", { WHO: "self", NAME: "ラップ" }, { N: numb(0) }),
        blk("act_warp", { PLACE: "スタート" }),
        ...prepare(),
      ]),
      msg("コースを3周しよう！ 青い加速パネルをふむと、はやくなるよ"),
      blk("act_time_limit", undefined, { SEC: numb(240) }),
    ]),
    lap(0, 1, "チェック1"),
    lap(1, 2, "チェック2"),
    lap(2, 3, "チェック3"),
    ev("ev_enter", 0, 0, { PLACE: "スタート" }, [
      ifBlock([[and(running(), and(isTeam("runner"), compare("EQ", pvar("チェックポイント"), num(3)))), [
        blk("act_var_set", { WHO: "self", NAME: "チェックポイント" }, { N: numb(0) }),
        blk("act_var_add", { WHO: "self", NAME: "ラップ" }, { N: numb(1) }),
        ifBlock([[compare("EQ", pvar("ラップ"), num(3)), [
          changeVar(GOALS, 1),
          blk("act_point", { WHO: "self" }, { N: { block: math("MINUS", num(11), getVar(GOALS)) } }),
          blk("act_set_team", { TEAM: "out" }),
          titleB(join(getVar(GOALS), text("位でゴール！"))),
          msgB(join(blk("val_name"), text(" が "), getVar(GOALS), text("位でゴール！"))),
          ifBlock([[compare("EQ", getVar(GOALS), blk("val_count")), [blk("act_ranking"), blk("act_game_end")]]]),
        ]]], [
          titleB(join(text("ラップ "), pvar("ラップ"), text(" / 3"))),
          blk("act_sound", { ID: "random.levelup" }),
        ]),
      ]]]),
    ], "チェック1→2→3の順に通ってからスタートにもどると、1周になります（近道できない）"),
    ev("ev_step_on", 0, 0, { ID: panel }, [
      ifBlock([[running(), [effect("speed", 3, 4), blk("act_sound", { ID: "note.bell" })]]]),
    ], "加速パネルをふむと、3秒間はやくなる"),
    ev("ev_time_up", 0, 0, undefined, [msg("時間切れ！"), blk("act_ranking"), blk("act_game_end")]),
    resetAfterGame(),
  ], [{ name: "ゴールした人数", id: GOALS }]);
  return newProject("ダッシュレース", [
    flagItem(),
    { kind: "block", id: "speed_panel", name: "加速パネル", pixels: SPEED_PANEL, block: { seconds: 1, light: 12 } },
  ], ws);
}

// ---- 7. サッカー ----
function soccer(): KoboProject {
  const ball = "kobo:soccer_ball";
  const RED = "v_red", BLUE = "v_blue";
  const score = () => join(text("赤 "), getVar(RED), text(" - "), getVar(BLUE), text(" 青"));
  const goal = (place: string, scorer: string, teamName: string): B =>
    ev("ev_mob_enter", 0, 0, { ID: ball, PLACE: place }, [
      ifBlock([[running(), [
        changeVar(scorer, 1),
        msgB(join(text(`${teamName}チームのゴール！  `), score())),
        each("all", [titleB(text("ゴール！")), blk("act_sound", { ID: "random.levelup" })]),
        blk("act_remove_mobs", { ID: ball }),
        withBody(blk("act_wait", undefined, { SEC: numb(2) }), [blk("act_spawn_at", { PLACE: "センター", ID: ball })]),
      ]]]),
    ]);
  const ws = workspace([
    joinWithFlag("スタートの旗を使うと、サッカー場ができて試合が始まるよ（2人以上で遊ぼう）"),
    ev("ev_item_use", 0, 0, { ID: FLAG }, [
      ifBlock([[not(running()), [
        fill("minecraft:air", -22, 22, 0, 5, -12, 12),
        fill("minecraft:grass_block", -22, 22, -1, -1, -12, 12),
        fill("minecraft:glass", -17, 17, 0, 1, -11, 11),
        fill("minecraft:air", -16, 16, 0, 1, -10, 10),
        fill("minecraft:air", -17, -17, 0, 1, -2, 2),
        fill("minecraft:air", 17, 17, 0, 1, -2, 2),
        fill("minecraft:red_wool", -21, -18, 0, 2, -3, 3),
        fill("minecraft:air", -20, -18, 0, 1, -2, 2),
        fill("minecraft:blue_wool", 18, 21, 0, 2, -3, 3),
        fill("minecraft:air", 18, 20, 0, 1, -2, 2),
        setPlace("センター", 0, 0, 0),
        setPlace("赤ゴール", -19, 0, 0),
        setPlace("青ゴール", 19, 0, 0),
        setPlace("赤じんち", -8, 0, 0),
        setPlace("青じんち", 8, 0, 0),
        blk("act_game_start"),
      ]]]),
    ], "旗を使った場所をまん中にして、サッカー場を自動でつくります"),
    ev("ev_game_start", 0, 0, undefined, [
      setVarTo(RED, num(0)),
      setVarTo(BLUE, num(0)),
      blk("act_split"),
      each("red", [blk("act_warp", { PLACE: "赤じんち" }), title("赤チーム"), say("青いゴールにボールを入れよう！")]),
      each("blue", [blk("act_warp", { PLACE: "青じんち" }), title("青チーム"), say("赤いゴールにボールを入れよう！")]),
      each("all", prepare()),
      blk("act_remove_mobs", { ID: ball }),
      blk("act_spawn_at", { PLACE: "センター", ID: ball }),
      blk("act_time_limit", undefined, { SEC: numb(180) }),
    ], "赤チームと青チームに分かれて、ボールをまん中に出します"),
    ev("ev_mob_hit", 0, 0, { ID: ball }, [blk("act_kick", undefined, { N: numb(1.2) })], "ボールをたたくと、見ている向きにけとばせる。上を向くとうき球になるよ"),
    goal("赤ゴール", BLUE, "青"),
    goal("青ゴール", RED, "赤"),
    ev("ev_time_up", 0, 0, undefined, [
      ifBlock([
        [compare("GT", getVar(RED), getVar(BLUE)), [msgB(join(text("赤チームの勝ち！  "), score()))]],
        [compare("GT", getVar(BLUE), getVar(RED)), [msgB(join(text("青チームの勝ち！  "), score()))]],
      ], [msgB(join(text("引き分け！  "), score()))]),
      blk("act_game_end"),
    ]),
    resetAfterGame([blk("act_remove_mobs", { ID: ball })]),
  ], [{ name: "赤の点", id: RED }, { name: "青の点", id: BLUE }]);
  return newProject("サッカー", [
    flagItem(),
    { kind: "mob", id: "soccer_ball", name: "サッカーボール", pixels: BALL, mob: { hp: 9999, speed: 0.25, hostile: false, attack: 1, scale: 0.8, shape: "cube", still: true } },
  ], ws);
}


const BASEBALL = drawFromRows(
  [
    "aaaaaaaaaaaaaaaa",
    "awwwwwwwwwwwwwwa",
    "awwrwwwwwwwwrwwa",
    "awwwrwwwwwwrwwwa",
    "awwrwwwwwwwwrwwa",
    "awwwrwwwwwwrwwwa",
    "awwrwwwwwwwwrwwa",
    "awwwrwwwwwwrwwwa",
    "awwrwwwwwwwwrwwa",
    "awwwrwwwwwwrwwwa",
    "awwrwwwwwwwwrwwa",
    "awwwrwwwwwwrwwwa",
    "awwrwwwwwwwwrwwa",
    "awwwwwwwwwwwwwwa",
    "awwwwwwwwwwwwwwa",
    "aaaaaaaaaaaaaaaa",
  ],
  { a: "#bdbdbd", w: "#ffffff", r: "#e0284a" },
);

const BAT = drawFromRows(
  [
    "..............aa",
    ".............abb",
    "............abbb",
    "...........abbba",
    "..........abbba.",
    ".........abbba..",
    "........abbba...",
    ".......abbba....",
    "......abba......",
    ".....abba.......",
    "....abba........",
    "...abba.........",
    "..cca...........",
    ".ccc............",
    ".cc.............",
    "................",
  ],
  { a: "#8d5a2b", b: "#d7a86e", c: "#23243a" },
);

const BASKETBALL = drawFromRows(
  [
    "aaaaaaaaaaaaaaaa",
    "abbbbbbkbbbbbbba",
    "abbbbbbkbbbbbbba",
    "akbbbbbkbbbbbbka",
    "abkbbbbkbbbbbkba",
    "abbkbbbkbbbbkbba",
    "abbbkbbkbbbkbbba",
    "akkkkkkkkkkkkkka",
    "abbbkbbkbbbkbbba",
    "abbkbbbkbbbbkbba",
    "abkbbbbkbbbbbkba",
    "akbbbbbkbbbbbbka",
    "abbbbbbkbbbbbbba",
    "abbbbbbkbbbbbbba",
    "abbbbbbkbbbbbbba",
    "aaaaaaaaaaaaaaaa",
  ],
  { a: "#b34700", b: "#ff8a1f", k: "#23243a" },
);

// ---- 8. ぬりバトル ----
function paintBattle(): KoboProject {
  const RED = "v_red", BLUE = "v_blue";
  const snow = "minecraft:snowball";
  const backHome = (): B => ifBlock([[isTeam("red"), [blk("act_warp", { PLACE: "赤じんち" })]]], [blk("act_warp", { PLACE: "青じんち" })]);
  const ws = workspace([
    joinWithFlag("スタートの旗を使うと、ぬりバトルのステージができて始まるよ（2人以上で遊ぼう）"),
    ev("ev_item_use", 0, 0, { ID: FLAG }, [
      ifBlock([[not(running()), [
        fill("minecraft:air", -16, 16, 0, 6, -16, 16),
        fill("minecraft:white_concrete", -16, 16, -1, -1, -16, 16),
        fill("minecraft:glass", -16, 16, 0, 2, -16, 16),
        fill("minecraft:air", -15, 15, 0, 2, -15, 15),
        fill("minecraft:white_concrete", -6, -5, 0, 1, -6, -5),
        fill("minecraft:white_concrete", 5, 6, 0, 1, -6, -5),
        fill("minecraft:white_concrete", -6, -5, 0, 1, 5, 6),
        fill("minecraft:white_concrete", 5, 6, 0, 1, 5, 6),
        fill("minecraft:white_concrete", -3, 3, 0, 1, 0, 0),
        setPlace("センター", 0, 0, 0),
        setPlace("赤じんち", 0, 0, -13),
        setPlace("青じんち", 0, 0, 13),
        blk("act_game_start"),
      ]]]),
    ], "白いステージとかくれる柱を自動でつくります"),
    ev("ev_game_start", 0, 0, undefined, [
      blk("act_split"),
      each("all", [...prepare(), give(snow, 16), backHome()]),
      each("red", [title("赤チーム"), say("雪玉を投げて、床を赤くぬろう！")]),
      each("blue", [title("青チーム"), say("雪玉を投げて、床を青くぬろう！")]),
      blk("act_point_reset"),
      blk("act_time_limit", undefined, { SEC: numb(120) }),
    ], "赤と青に分かれて、雪玉を16こずつくばります"),
    ev("ev_shot_block", 0, 0, undefined, [
      ifBlock([[running(), [blk("act_paint_team", { SIZE: 2 }), blk("act_point", { WHO: "self" }, { N: numb(1) })]]]),
    ], "じぶん＝投げた人。当たったところのまわりを、チームの色でぬります"),
    ev("ev_shot_player", 0, 0, undefined, [
      ifBlock([[and(running(), not(and(isTeam("red"), blk("val_other_is_team", { TEAM: "red" })))), [
        ifBlock([[not(and(isTeam("blue"), blk("val_other_is_team", { TEAM: "blue" }))), [
          blk("act_point", { WHO: "other" }, { N: numb(5) }),
          say("やられた！ じんちにもどるよ"),
          backHome(),
        ]]]),
      ]]]),
    ], "じぶん＝当たった人。ちがうチームの雪玉に当たったら、じんちにもどされる"),
    ev("ev_interval", 0, 0, { SEC: 1 }, [
      ifBlock([[and(running(), compare("LT", blk("val_item_count", { ID: snow }), num(16))), [give(snow, 1)]]]),
    ], "1秒ごとに、雪玉が1こずつふえる（16こまで）"),
    ev("ev_time_up", 0, 0, undefined, [
      setVarTo(RED, blk("val_count_blocks", { PLACE: "センター", SIZE: 31, ID: "minecraft:red_wool" })),
      setVarTo(BLUE, blk("val_count_blocks", { PLACE: "センター", SIZE: 31, ID: "minecraft:blue_wool" })),
      msgB(join(text("赤 "), getVar(RED), text(" マス  ／  青 "), getVar(BLUE), text(" マス"))),
      ifBlock([
        [compare("GT", getVar(RED), getVar(BLUE)), [each("all", [titleB(text("赤チームの勝ち！"))])]],
        [compare("GT", getVar(BLUE), getVar(RED)), [each("all", [titleB(text("青チームの勝ち！"))])]],
      ], [each("all", [titleB(text("引き分け！"))])]),
      blk("act_game_end"),
    ], "時間切れになったら、床の赤と青のマスを数えて、多いほうが勝ち"),
    resetAfterGame(),
  ], [{ name: "赤のマス", id: RED }, { name: "青のマス", id: BLUE }]);
  return newProject("ぬりバトル", [flagItem()], ws);
}

// ---- 9. ホームラン競争 ----
function homeRun(): KoboProject {
  const ball = "kobo:baseball";
  const bat = "kobo:bat";
  const LEFT = "v_left";
  const ws = workspace([
    joinWithFlag("スタートの旗を使うと、野球場ができてホームラン競争が始まるよ"),
    ev("ev_item_use", 0, 0, { ID: FLAG }, [
      ifBlock([[not(running()), [
        fill("minecraft:air", -15, 15, 0, 10, -4, 45),
        fill("minecraft:grass_block", -15, 15, -1, -1, -4, 45),
        fill("minecraft:gold_block", -15, 15, -1, -1, 30, 30),
        fill("minecraft:white_concrete", 0, 0, -1, -1, 0, 0),
        fill("minecraft:sand", -1, 1, -1, -1, 11, 13),
        setPlace("ホーム", 0, 0, 0),
        setPlace("マウンド", 0, 0, 12),
        blk("act_game_start"),
      ]]]),
    ], "旗を使った場所がホームベース。前に野球場をつくります（金のラインより先がホームラン）"),
    ev("ev_game_start", 0, 0, undefined, [
      blk("act_point_reset"),
      setVarTo(LEFT, num(10)),
      each("all", [blk("act_warp_face", { PLACE: "ホーム", PLACE2: "マウンド" }), ...prepare(), give(bat)]),
      msg("ピッチャーが10球投げるよ。ボールが来たら、バットでたたいて打ち返そう！"),
      withBody(blk("act_wait", undefined, { SEC: numb(2) }), [procCall("投げる")]),
    ], "全員をホームベースに集めて、マウンドの方を向かせます"),
    procDef("投げる", 0, 0, [
      ifBlock([[and(running(), compare("GT", getVar(LEFT), num(0))), [
        changeVar(LEFT, -1),
        blk("act_throw", { ID: ball, PLACE: "マウンド", PLACE2: "ホーム" }, { N: numb(2) }),
        each("all", [blk("act_actionbar", undefined, { TEXT: { block: join(text("のこり "), getVar(LEFT), text(" 球")) } })]),
        withBody(blk("act_wait", undefined, { SEC: numb(5) }), [procCall("投げる")]),
      ]]], [
        withBody(blk("act_wait", undefined, { SEC: numb(3) }), [blk("act_ranking"), blk("act_game_end")]),
      ]),
    ], "マイブロック「投げる」は、5秒まってから自分をもう一度よびます（くりかえしのしくみ）"),
    ev("ev_mob_hit", 0, 0, { ID: ball }, [blk("act_kick", undefined, { N: numb(3.5) }), blk("act_sound", { ID: "random.explode" })],
      "ボールをたたくと、見ている向きに飛んでいく。少し上を向いて打つのがコツ"),
    ev("ev_mob_land", 0, 0, { ID: ball }, [
      ifBlock([[blk("val_has_owner"), [
        ifBlock([
          [compare("GT", blk("val_distance", { PLACE: "ホーム" }), num(29)), [
            each("all", [titleB(text("ホームラン！"))]),
            blk("act_point", { WHO: "self" }, { N: numb(3) }),
          ]],
          [compare("GT", blk("val_distance", { PLACE: "ホーム" }), num(9)), [
            titleB(text("ヒット！")),
            blk("act_point", { WHO: "self" }, { N: numb(1) }),
          ]],
        ], [titleB(text("ファウル"))]),
        msgB(join(blk("val_name"), text(" の打球  "), blk("val_distance", { PLACE: "ホーム" }), text(" ブロック"))),
      ]]], [msg("ストライク！")]),
      blk("act_remove_this"),
    ], "じぶん＝最後に打った人。だれも打っていなければストライク。30ブロック以上でホームラン"),
    resetAfterGame([blk("act_remove_mobs", { ID: ball })]),
  ], [{ name: "のこり球", id: LEFT }]);
  return newProject("ホームラン競争", [
    flagItem(),
    { kind: "item", id: "bat", name: "バット", pixels: BAT, item: { stack: 1, glint: false, food: false, handEquipped: true } },
    { kind: "mob", id: "baseball", name: "野球ボール", pixels: BASEBALL, mob: { hp: 9999, speed: 0.25, hostile: false, attack: 1, scale: 0.5, shape: "cube", still: true } },
  ], ws);
}

// ---- 10. バスケ（シュート対決） ----
function basketball(): KoboProject {
  const ball = "kobo:basketball_mob";
  const item = "kobo:basketball";
  const ws = workspace([
    joinWithFlag("スタートの旗を使うと、バスケのゴールができてシュート対決が始まるよ"),
    ev("ev_item_use", 0, 0, { ID: FLAG }, [
      ifBlock([[not(running()), [
        fill("minecraft:air", -8, 8, 0, 8, -2, 16),
        fill("minecraft:oak_planks", -8, 8, -1, -1, -2, 16),
        fill("minecraft:gray_concrete", 0, 0, 0, 6, 14, 14),
        fill("minecraft:white_concrete", -2, 2, 4, 6, 13, 13),
        fill("minecraft:orange_concrete", -1, 1, 3, 3, 10, 12),
        fill("minecraft:air", 0, 0, 3, 3, 11, 11),
        setPlace("シュート", 0, 0, 4),
        setPlace("リング", 0, 3, 11),
        blk("act_game_start"),
      ]]]),
    ], "旗を使った場所の前に、バスケのゴールをつくります（オレンジのわっかのまん中に入れる）"),
    ev("ev_game_start", 0, 0, undefined, [
      blk("act_point_reset"),
      each("all", [
        blk("act_warp_face", { PLACE: "シュート", PLACE2: "リング" }),
        ...prepare(),
        give(item),
        blk("act_var_set", { WHO: "self", NAME: "ボール" }, { N: numb(1) }),
      ]),
      msg("バスケットボールを使うと、見ている向きに投げられるよ。リングに入れたら+2ポイント！"),
      blk("act_time_limit", undefined, { SEC: numb(90) }),
    ]),
    ev("ev_item_use", 0, 0, { ID: item }, [
      ifBlock([[and(running(), compare("GT", pvar("ボール"), num(0))), [
        blk("act_var_add", { WHO: "self", NAME: "ボール" }, { N: numb(-1) }),
        blk("act_throw_look", { ID: ball }, { N: numb(1.1) }),
      ]]], [blk("act_actionbar", undefined, { TEXT: txt("ボールがもどってくるまで待ってね") })]),
    ], "ボールは1人1こ。投げたボールが地面に落ちると、手もとにもどる"),
    ev("ev_mob_enter", 0, 0, { ID: ball, PLACE: "リング", R: 1 }, [
      ifBlock([[and(running(), blk("val_has_owner")), [
        blk("act_point", { WHO: "self" }, { N: numb(2) }),
        titleB(text("ナイスシュート！")),
        blk("act_sound", { ID: "random.levelup" }),
        blk("act_particle", { ID: "minecraft:totem_particle" }),
        msgB(join(blk("val_name"), text(" がシュートを決めた！"))),
      ]]]),
    ], "じぶん＝投げた人。リングのまん中（はんい1）を通ったらゴール"),
    ev("ev_mob_land", 0, 0, { ID: ball }, [
      blk("act_var_add", { WHO: "self", NAME: "ボール" }, { N: numb(1) }),
      blk("act_remove_this"),
    ], "地面に落ちたボールは消えて、投げた人の手もとにもどる"),
    ev("ev_time_up", 0, 0, undefined, [blk("act_ranking"), blk("act_game_end")]),
    resetAfterGame([blk("act_remove_mobs", { ID: ball })]),
  ]);
  return newProject("バスケ", [
    flagItem(),
    { kind: "item", id: "basketball", name: "バスケットボール", pixels: BASKETBALL, item: { stack: 1, glint: false, food: false, handEquipped: false } },
    { kind: "mob", id: "basketball_mob", name: "ボール", pixels: BASKETBALL, mob: { hp: 9999, speed: 0.25, hostile: false, attack: 1, scale: 0.6, shape: "cube", still: true } },
  ], ws);
}


// ---- 11. すごろくパーティ ----
function sugorokuParty(): KoboProject {
  const DICE = "v_dice", R = "v_r2", MINI = "v_mini";
  const ROUNDS = 5;
  const coin = (n: number): B => blk("act_var_add", { WHO: "self", NAME: "コイン" }, { N: numb(n) });
  const thenNext = (sec = 1.5): B => withBody(blk("act_wait", undefined, { SEC: numb(sec) }), [blk("act_next_turn")]);
  const bool = (v: boolean): B => blk("logic_boolean", { BOOL: v ? "TRUE" : "FALSE" });
  const ws = workspace([
    joinWithFlag("スタートの旗を使うと、すごろく盤ができてパーティが始まるよ（2〜4人がおすすめ）"),
    ev("ev_item_use", 0, 0, { ID: FLAG }, [
      ifBlock([[not(running()), [
        blk("act_board", { SIDE: 8 }),
        blk("act_floor_at", { PLACE: "ボードのまん中", ID: "minecraft:white_concrete", SIZE: 11 }),
        blk("act_game_start"),
      ]]]),
    ], "旗を使った場所を角にして、1周28マスのすごろく盤をつくります。まん中はミニゲームの広場"),
    ev("ev_game_start", 0, 0, undefined, [
      blk("act_point_reset"),
      each("all", [
        ...prepare(),
        blk("act_var_set", { WHO: "self", NAME: "コイン" }, { N: numb(10) }),
        blk("act_var_set", { WHO: "self", NAME: "スター" }, { N: numb(0) }),
        blk("act_go_square", undefined, { N: numb(0) }),
      ]),
      msg(`サイコロでマスを進もう。青＋3コイン、赤－3コイン、緑はハプニング。金色のスターマスで10コイン出すとスターがもらえる。${ROUNDS}ラウンドでスターがいちばん多い人の勝ち！`),
      withBody(blk("act_wait", undefined, { SEC: numb(3) }), [blk("act_start_turns")]),
    ], "コイン10まいでスタート"),

    procDef("コインを見せる", 0, 0, [
      blk("act_actionbar", undefined, { TEXT: { block: join(text("コイン "), pvar("コイン"), text("    スター "), pvar("スター")) } }),
    ]),
    procDef("サイコロメニュー", 0, 0, [
      procCall("コインを見せる"),
      {
        type: "act_menu",
        fields: { B1: "サイコロをふる", B2: "コインとスターを見る", B3: "パスする" },
        inputs: {
          TITLE: { block: join(text("ラウンド "), blk("val_round"), text(` / ${ROUNDS}  あなたのばん`)) },
          DO1: { block: chain([
            setVarTo(DICE, randomInt(1, 6)),
            each("all", [titleB(join(text("サイコロ "), getVar(DICE)))]),
            blk("act_sound", { ID: "random.levelup" }),
            withBody(blk("act_wait", undefined, { SEC: numb(1) }), [blk("act_move", undefined, { N: { block: getVar(DICE) } })]),
          ]) },
          DO2: { block: chain([
            say("いまのコインとスターは、画面の下を見てね"),
            procCall("サイコロメニュー"),
          ]) },
          DO3: { block: chain([msgB(join(blk("val_name"), text(" はパスした"))), blk("act_next_turn")]) },
        },
      },
    ], "ボタンメニュー：3つのボタンで、おしたボタンの中のブロックが動きます"),
    ev("ev_turn", 0, 0, undefined, [
      msgB(join(blk("val_name"), text(" のばん！"))),
      title("あなたのばん！"),
      procCall("サイコロメニュー"),
    ]),

    ev("ev_land", 0, 0, { COLOR: "blue" }, [coin(3), title("+3 コイン"), blk("act_sound", { ID: "random.orb" }), procCall("コインを見せる"), thenNext()]),
    ev("ev_land", 0, 0, { COLOR: "red" }, [
      coin(-3),
      ifBlock([[compare("LT", pvar("コイン"), num(0)), [blk("act_var_set", { WHO: "self", NAME: "コイン" }, { N: numb(0) })]]]),
      title("-3 コイン…"), procCall("コインを見せる"), thenNext(),
    ]),
    ev("ev_land", 0, 0, { COLOR: "green" }, [
      setVarTo(R, randomInt(1, 3)),
      ifBlock([
        [compare("EQ", getVar(R), num(1)), [title("ラッキー！ +10コイン"), coin(10)]],
        [compare("EQ", getVar(R), num(2)), [title("どこかへワープ！"), blk("act_go_square", undefined, { N: { block: randomInt(1, 27) } })]],
      ], [title("スタートにもどる…"), blk("act_go_square", undefined, { N: numb(0) })]),
      procCall("コインを見せる"),
      thenNext(2),
    ], "ハプニング：3つのうち、どれかがランダムで起きる"),
    ev("ev_land", 0, 0, { COLOR: "star" }, [
      {
        type: "act_ask",
        inputs: {
          TEXT: { block: text("10コインでスターを買う？") },
          YES: { block: chain([
            ifBlock([[compare("GT", pvar("コイン"), num(9)), [
              coin(-10),
              blk("act_var_add", { WHO: "self", NAME: "スター" }, { N: numb(1) }),
              blk("act_point", { WHO: "self" }, { N: numb(1) }),
              each("all", [titleB(text("スターゲット！"))]),
              msgB(join(blk("val_name"), text(" がスターをゲット！"))),
              blk("act_move_star"),
            ]]], [say("コインがたりない…")]),
            procCall("コインを見せる"),
            thenNext(2),
          ]) },
          NO: { block: chain([thenNext(1)]) },
        },
      },
    ], "しつもん：はい・いいえ のボタンが出ます"),
    ev("ev_land", 0, 0, { COLOR: "start" }, [coin(5), title("スタートボーナス +5コイン"), procCall("コインを見せる"), thenNext()]),

    ev("ev_round_end", 0, 0, undefined, [
      ifBlock([[compare("GT", blk("val_round"), num(ROUNDS)), [
        msg(`${ROUNDS}ラウンド終了！ スターの数で結果発表！`),
        blk("act_ranking"),
        blk("act_game_end"),
      ]]], [
        setVarTo(MINI, bool(false)),
        msg("ミニゲーム！ まん中の広場にダイヤモンドブロックが出るよ。最初にふんだ人が +5コイン！"),
        each("all", [blk("act_warp", { PLACE: "ボードのまん中" })]),
        withBody(blk("act_wait", undefined, { SEC: numb(3) }), [
          blk("act_place_at", { PLACE: "ボードのまん中", ID: "minecraft:diamond_block" }, {
            X: { block: randomInt(-4, 4) }, Y: numb(-1), Z: { block: randomInt(-4, 4) },
          }),
          setVarTo(MINI, bool(true)),
          each("all", [titleB(text("さがせ！"))]),
        ]),
      ]),
    ], "みんなのばんが終わるたびにミニゲーム。最後のラウンドが終わったら結果発表"),
    ev("ev_step_on", 0, 0, { ID: "minecraft:diamond_block" }, [
      ifBlock([[getVar(MINI), [
        setVarTo(MINI, bool(false)),
        coin(5),
        blk("act_place", { ID: "minecraft:white_concrete", X: 0, Y: -1, Z: 0 }),
        each("all", [titleB(join(blk("val_name"), text(" の勝ち！")))]),
        msgB(join(blk("val_name"), text(" がミニゲームで +5コイン！"))),
        withBody(blk("act_wait", undefined, { SEC: numb(2) }), [
          each("all", [blk("act_go_square", undefined, { N: { block: pvar("マス") } })]),
          blk("act_next_turn"),
        ]),
      ]]]),
    ], "ミニゲームのあとは、みんな自分のマスにもどって次のラウンドへ"),
    resetAfterGame(),
  ], [{ name: "サイコロ", id: DICE }, { name: "ハプニング", id: R }, { name: "ミニゲーム中", id: MINI }]);
  return newProject("すごろくパーティ", [flagItem()], ws);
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
  { id: "hide", name: "ブロックかくれんぼ", emoji: "📦", level: "★★", desc: "ブロックに化けてかくれる。鬼に見つかったら鬼になる。マイブロックの使い方もわかる", build: hideAndSeek },
  { id: "smash", name: "ふっとばしバトル", emoji: "💥", level: "★★", desc: "たたかれるほどダメージ%がふえて遠くへふっとぶ。空中ステージから落ちるとストックがへる", build: smashBattle },
  { id: "race", name: "ダッシュレース", emoji: "🏁", level: "★★★", desc: "コースを自動でつくって3周レース。チェックポイント・ラップ・加速パネル入り", build: dashRace },
  { id: "soccer", name: "サッカー", emoji: "⚽", level: "★★★", desc: "赤と青のチーム戦。ボールをけってゴールに入れよう。サッカー場も自動でつくる", build: soccer },
  { id: "paint", name: "ぬりバトル", emoji: "🎨", level: "★★★", desc: "雪玉を投げて床をチームの色にぬる。時間切れでマスの数が多いチームの勝ち", build: paintBattle },
  { id: "homerun", name: "ホームラン競争", emoji: "⚾", level: "★★★", desc: "ピッチャーが投げる10球を打ち返す。飛んだきょりでヒット・ホームラン", build: homeRun },
  { id: "basket", name: "バスケ", emoji: "🏀", level: "★★", desc: "ボールを投げてリングに入れるシュート対決。投げたボールは手もとにもどる", build: basketball },
  { id: "party", name: "すごろくパーティ", emoji: "🎲", level: "★★★★", desc: "サイコロでマスを進んでコインとスターを集める。ラウンドごとにミニゲーム。ボタンメニューの使い方もわかる", build: sugorokuParty },
];
