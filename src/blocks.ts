// アドオン工房のオリジナルブロックと、ブロック → JavaScript の変換ルール
import * as Blockly from "blockly";
import { javascriptGenerator, Order } from "blockly/javascript";
import {
  VANILLA_ITEMS, VANILLA_BLOCKS, VANILLA_MOBS, EFFECTS, SOUNDS, PARTICLES, WEATHERS, TIMES,
  TEAMS, GAMEMODES, DISGUISES, type Option,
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
  game: "#E0559B",
};

type Def = Record<string, unknown>;
const defs: Record<string, Def> = {};

function eventBlock(type: string, message: string, args: Def[], colour = COLORS.event, tooltip = "このできごとが起きたら、中のブロックが動きます") {
  defs[type] = {
    message0: message,
    args0: args,
    message1: "%1",
    args1: [{ type: "input_statement", name: "DO" }],
    colour,
    tooltip,
  };
}

function actionBlock(type: string, message: string, args: Def[], colour = COLORS.action, tooltip = "") {
  defs[type] = { message0: message, args0: args, previousStatement: null, nextStatement: null, colour, tooltip };
}

function valueBlock(type: string, message: string, output: string, colour = COLORS.player, args: Def[] = []) {
  defs[type] = { message0: message, args0: args, output, colour };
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
valueBlock("val_other_name", "あいての名前", "String");
actionBlock("act_clear_inv", "持ち物をぜんぶけす", [], COLORS.player);
actionBlock("act_heal", "体力を全回復", [], COLORS.player);
actionBlock("act_gamemode", "ゲームモードを %1 にする", [dd("ID", GAMEMODES)], COLORS.player);
actionBlock("act_knockback", "ふっとぶ 強さ %1", [num("N")], COLORS.player, "あいてがいるときは、あいてと反対の向きにふっとびます");
actionBlock("act_give_random", "%1 か %2 か %3 をランダムに %4 こもらう", [dd("A", giveMenu), dd("B", giveMenu), dd("C", giveMenu), num("N")], COLORS.player);
actionBlock("act_place_random", "%1 か %2 か %3 か %4 をランダムに置く  よこ %5 うえ %6 おく %7", [dd("A", blockMenu), dd("B", blockMenu), dd("C", blockMenu), dd("D", blockMenu), fnum("X", 0), fnum("Y", 0), fnum("Z", 0)], COLORS.world);
actionBlock("act_floor", "足もとに %1 の床をつくる  広さ %2", [dd("ID", blockMenu), fnum("SIZE", 15, 3, 61)], COLORS.world, "ゲームのステージにちょうどいい、平らな床をつくります（上の空間もあけます）");
actionBlock("act_actionbar", "画面の下に %1 を出す", [val("TEXT")]);

// ---- ゲーム ----
const fplace = (text: string) => ({ type: "field_input", name: "PLACE", text });
const HIT = "じぶん＝こうげきされた人、あいて＝こうげきした人";
eventBlock("ev_game_start", "ゲームがスタートしたとき", [], COLORS.game, "「ゲームスタート！」のブロックのあと、3・2・1のカウントダウンが終わると動きます");
eventBlock("ev_game_end", "ゲームが終わったとき", [], COLORS.game);
eventBlock("ev_time_up", "時間切れになったとき", [], COLORS.game);
eventBlock("ev_player_hit", "プレイヤーがこうげきされたとき", [], COLORS.game, HIT);
eventBlock("ev_player_die", "プレイヤーがやられたとき", [], COLORS.game, "じぶん＝やられた人、あいて＝たおした人");
eventBlock("ev_shot_player", "弾がプレイヤーに当たったとき", [], COLORS.game, "じぶん＝当たった人、あいて＝うった人（雪玉・矢など）");
eventBlock("ev_shot_block", "弾がブロックに当たったとき", [], COLORS.game, "じぶん＝うった人。場所は当たったブロック");
eventBlock("ev_enter", "場所 %1 に着いたとき", [fplace("ゴール")], COLORS.game);
eventBlock("ev_below", "場所 %1 より %2 ブロック下に落ちたとき", [fplace("ステージ"), fnum("N", 5, 1)], COLORS.game);
eventBlock("ev_break_at", "場所 %1 のブロックをこわしたとき", [fplace("ワンブロック")], COLORS.game, "どんなブロックでも、その場所のブロックをこわしたら動きます");
actionBlock("act_game_start", "ゲームスタート！（3・2・1）", [], COLORS.game);
actionBlock("act_game_end", "ゲームおわり", [], COLORS.game);
actionBlock("act_time_limit", "制限時間を %1 秒にする", [num("SEC")], COLORS.game, "画面の下にのこり時間が出て、0になると「時間切れになったとき」が動きます");
actionBlock("act_each", "%1 のひとりひとりに %2 %3", [dd("TEAM", TEAMS), { type: "input_dummy" }, { type: "input_statement", name: "DO" }], COLORS.game, "中のブロックの「じぶん」が、ひとりずつ入れかわって動きます");
actionBlock("act_split", "みんなを赤チームと青チームに分ける", [], COLORS.game);
actionBlock("act_pick_oni", "ランダムに %1 人を鬼にする（ほかはにげる人）", [fnum("N", 1, 1, 20)], COLORS.game);
actionBlock("act_set_team", "じぶんを %1 にする", [dd("TEAM", TEAMS.slice(1))], COLORS.game);
actionBlock("act_point", "%1 のポイントを %2 ふやす", [dd("WHO", [["じぶん", "self"], ["あいて", "other"]]), num("N")], COLORS.game, "へらすときはマイナスの数にします");
actionBlock("act_point_reset", "みんなのポイントを0にする", [], COLORS.game);
actionBlock("act_ranking", "けっか発表（ランキング）", [], COLORS.game);
actionBlock("act_set_place", "ここを場所 %1 にする  よこ %2 うえ %3 おく %4", [fplace("スタート"), fnum("X", 0), fnum("Y", 0), fnum("Z", 0)], COLORS.game, "場所はワールドに保存されて、ワープや「着いたとき」に使えます");
actionBlock("act_warp", "場所 %1 へワープ", [fplace("スタート")], COLORS.game);
valueBlock("val_running", "ゲーム中？", "Boolean", COLORS.game);
valueBlock("val_time_left", "のこり時間", "Number", COLORS.game);
valueBlock("val_point", "じぶんのポイント", "Number", COLORS.game);
valueBlock("val_is_team", "じぶんは %1？", "Boolean", COLORS.game, [dd("TEAM", TEAMS.slice(1))]);
valueBlock("val_team_count", "%1 の人数", "Number", COLORS.game, [dd("TEAM", TEAMS)]);
valueBlock("val_has_place", "場所 %1 がある？", "Boolean", COLORS.game, [fplace("スタート")]);

// ---- 第3弾：かくれんぼ・バトル・レース・スポーツ用 ----
const WHO = dd("WHO", [["じぶん", "self"], ["あいて", "other"]]);
const fname = (text: string) => ({ type: "field_input", name: "NAME", text });
const xyz6 = ["X1", "X2", "Y1", "Y2", "Z1", "Z2"];
actionBlock("act_var_add", "%1 の %2 を %3 ふやす", [WHO, fname("ストック"), num("N")], COLORS.game, "プレイヤーひとりひとりが持つ数です（ストック、ラップ、ダメージなど）。へらすときはマイナスの数");
actionBlock("act_var_set", "%1 の %2 を %3 にする", [WHO, fname("ストック"), num("N")], COLORS.game);
valueBlock("val_var", "じぶんの %1", "Number", COLORS.game, [fname("ストック")]);
valueBlock("val_other_is_team", "あいては %1？", "Boolean", COLORS.game, [dd("TEAM", TEAMS.slice(1))]);
actionBlock("act_floor_at", "場所 %1 に %2 の床をつくる  広さ %3", [fplace("ステージ"), dd("ID", blockMenu), fnum("SIZE", 15, 3, 61)], COLORS.game, "空の上でも、場所の高さに床をつくれます");
actionBlock("act_disguise", "%1 に化ける", [dd("ID", DISGUISES.map(([n, id]) => [n, id]))], COLORS.game, "とうめいになって、ブロックの形でついていきます。止まって2秒たつと、マスにぴったり合います");
actionBlock("act_undisguise", "化けるのをやめる", [], COLORS.game);
valueBlock("val_disguised", "化けている？", "Boolean", COLORS.game);
eventBlock("ev_found", "化けている人が見つかったとき", [], COLORS.game, "じぶん＝見つかった人、あいて＝見つけた人（化けたブロックをたたいたとき）");
eventBlock("ev_step_on", "%1 の上に乗ったとき", [dd("ID", blockMenu)], COLORS.event, "加速パネルやジャンプ台に使えます");
eventBlock("ev_mob_enter", "%1 が場所 %2 に着いたとき（はんい %3）", [dd("ID", mobMenu), fplace("ゴール"), fnum("R", 2.5, 0.5, 10)], COLORS.game, "ボールがゴールに入ったとき、などに使えます。じぶん＝最後にけった・投げた人");

// ---- 第4弾：ぬりバトル・野球・バスケ用 ----
actionBlock("act_paint", "当たったところのまわりを %1 でぬる  大きさ %2", [dd("ID", blockMenu), fnum("SIZE", 2, 1, 4)], COLORS.world, "「弾がブロックに当たったとき」の中で使います（空気とガラスはぬりません）");
actionBlock("act_paint_team", "じぶんのチームの色でぬる  大きさ %1", [fnum("SIZE", 2, 1, 4)], COLORS.game, "赤チームは赤い羊毛、青チームは青い羊毛でぬります");
valueBlock("val_count_blocks", "場所 %1 の広さ %2 の床にある %3 の数", "Number", COLORS.game, [fplace("センター"), fnum("SIZE", 31, 3, 61), dd("ID", blockMenu)]);
valueBlock("val_item_count", "持っている %1 の数", "Number", COLORS.player, [dd("ID", giveMenu)]);
actionBlock("act_throw", "%1 を 場所 %2 から 場所 %3 に向けて投げる  強さ %4", [dd("ID", mobMenu), fplace("マウンド"), { type: "field_input", name: "PLACE2", text: "ホーム" }, num("N")], COLORS.world, "山なりに投げます。強さが大きいほど、はやくてまっすぐ");
actionBlock("act_throw_look", "見ている向きに %1 を投げる  強さ %2", [dd("ID", mobMenu), num("N")], COLORS.player, "投げた人が「じぶん」として記録されます");
eventBlock("ev_mob_land", "%1 が地面に落ちたとき", [dd("ID", mobMenu)], COLORS.game, "じぶん＝最後にけった・投げた人（いないときは、だれでもない）");
actionBlock("act_remove_this", "このモブを消す", [], COLORS.world, "「モブが〜したとき」の中で使います");
valueBlock("val_distance", "場所 %1 からのきょり", "Number", COLORS.game, [fplace("ホーム")]);
valueBlock("val_has_owner", "じぶんがいる？", "Boolean", COLORS.game);
// ---- 第5弾：すごろく・ターン・メニュー ----
const SQUARES: Option[] = [["青", "blue"], ["赤", "red"], ["緑（ハプニング）", "green"], ["スター", "star"], ["スタート", "start"]];
actionBlock("act_board", "ここに すごろく盤をつくる  1辺 %1 マス", [fnum("SIDE", 8, 3, 15)], COLORS.game, "ぐるっと1周のすごろく盤をつくります（青・赤・緑・スター・スタートのマス）。まん中は「ボードのまん中」という場所になります");
actionBlock("act_move", "すごろくで %1 マスすすむ", [num("N")], COLORS.game, "1マスずつ進んで、止まったマスの「〇〇マスに止まったとき」が動きます");
actionBlock("act_go_square", "すごろくの %1 番のマスへワープ", [num("N")], COLORS.game, "スタートは0番。ワープしたときは「止まったとき」は動きません");
eventBlock("ev_land", "%1 マスに止まったとき", [dd("COLOR", SQUARES)], COLORS.game, "じぶん＝止まった人");
actionBlock("act_move_star", "スターを べつのマスにうつす", [], COLORS.game);
actionBlock("act_start_turns", "じゅんばんを はじめる", [], COLORS.game, "名前のじゅんに、ひとりずつ「じぶんのばんになったとき」が動きます");
actionBlock("act_next_turn", "つぎの人のばんにする", [], COLORS.game, "みんなのばんが終わったら、先に「みんなのばんが終わったとき」が動きます");
eventBlock("ev_turn", "じぶんのばんになったとき", [], COLORS.game);
eventBlock("ev_round_end", "みんなのばんが終わったとき", [], COLORS.game, "ミニゲームなどをして、最後に「つぎの人のばんにする」を使うと、次のラウンドが始まります");
valueBlock("val_round", "ラウンド", "Number", COLORS.game);
const ftext = (name: string, text: string) => ({ type: "field_input", name, text });
defs["act_menu"] = {
  message0: "ボタンメニュー %1", args0: [val("TITLE")],
  message1: "ボタン1 %1 %2", args1: [ftext("B1", "サイコロをふる"), { type: "input_statement", name: "DO1" }],
  message2: "ボタン2 %1 %2", args2: [ftext("B2", "コインを見る"), { type: "input_statement", name: "DO2" }],
  message3: "ボタン3 %1 %2", args3: [ftext("B3", "パス"), { type: "input_statement", name: "DO3" }],
  previousStatement: null, nextStatement: null, colour: COLORS.game,
  tooltip: "じぶんの画面にボタンが3つ出て、おしたボタンの中のブロックが動きます。ボタン名を空にすると、そのボタンは出ません",
};
defs["act_ask"] = {
  message0: "しつもん %1", args0: [val("TEXT")],
  message1: "はい のとき %1", args1: [{ type: "input_statement", name: "YES" }],
  message2: "いいえ のとき %1", args2: [{ type: "input_statement", name: "NO" }],
  previousStatement: null, nextStatement: null, colour: COLORS.game,
  tooltip: "じぶんの画面に「はい」「いいえ」のボタンが出ます",
};
actionBlock("act_place_at", "場所 %1 から よこ %3 うえ %4 おく %5 に %2 を置く", [fplace("ミニゲーム"), dd("ID", blockMenu), num("X"), num("Y"), num("Z")], COLORS.world, "位置にランダムな数も入れられます");

actionBlock("act_warp_face", "場所 %1 へワープして 場所 %2 の方を向く", [fplace("ホーム"), { type: "field_input", name: "PLACE2", text: "マウンド" }], COLORS.game);
actionBlock("act_kick", "モブをけとばす  強さ %1", [num("N")], COLORS.world, "「モブをたたいたとき」の中で使うと、見ている向きにとんでいきます");
actionBlock("act_remove_mobs", "%1 をぜんぶ消す", [dd("ID", mobMenu)], COLORS.world);
actionBlock("act_spawn_at", "場所 %1 に %2 を1ぴき出す", [fplace("センター"), dd("ID", mobMenu)], COLORS.world);
actionBlock("act_fill", "%1 で四角をうめる  よこ %2 〜 %3  うえ %4 〜 %5  おく %6 〜 %7", [dd("ID", blockMenu), ...xyz6.map((k) => fnum(k, 0))], COLORS.world, "いる場所からの位置で、四角い範囲をブロックでうめます。空気でうめると、けせます");

// 日本語の変数名・マイブロック名を、そのままJavaScriptの名前として使う（JavaScriptは日本語の名前もOK）
// （Blocklyの内部の関数を置きかえるので、型チェックを通すために any を使う）
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const namesProto = Blockly.Names.prototype as any;
const originalSafeName = namesProto.safeName;
namesProto.safeName = function (name: string) {
  return /^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(name) ? name : originalSafeName.call(this, name);
};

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
  g.forBlock["val_other_name"] = () => ["kobo.otherName()", Order.FUNCTION_CALL];
  g.forBlock["act_clear_inv"] = () => `kobo.clearInventory();\n`;
  g.forBlock["act_heal"] = () => `kobo.heal();\n`;
  g.forBlock["act_gamemode"] = (b) => `kobo.gamemode(${id(b)});\n`;
  g.forBlock["act_knockback"] = (b) => `kobo.knockback(${v(b, "N", "2")});\n`;
  const ids = (b: Blockly.Block, names: string[]) => `[${names.map((n) => q(b.getFieldValue(n))).join(", ")}]`;
  const xyz = (b: Blockly.Block) => ["X", "Y", "Z"].map((n) => Number(b.getFieldValue(n))).join(", ");
  g.forBlock["act_give_random"] = (b) => `kobo.giveRandom(${ids(b, ["A", "B", "C"])}, ${v(b, "N", "1")});\n`;
  g.forBlock["act_place_random"] = (b) => `kobo.placeRandom(${ids(b, ["A", "B", "C", "D"])}, ${xyz(b)});\n`;
  g.forBlock["act_floor"] = (b) => `kobo.floor(${id(b)}, ${Number(b.getFieldValue("SIZE"))});\n`;
  g.forBlock["act_actionbar"] = (b) => `kobo.actionbar(${v(b, "TEXT", "''")});\n`;

  // ゲーム
  const place = (b: Blockly.Block) => q(String(b.getFieldValue("PLACE")));
  const team = (b: Blockly.Block) => q(b.getFieldValue("TEAM"));
  g.forBlock["ev_game_start"] = (b) => `kobo.on("start", () => {\n${body(b)}});\n\n`;
  g.forBlock["ev_game_end"] = (b) => `kobo.on("end", () => {\n${body(b)}});\n\n`;
  g.forBlock["ev_time_up"] = (b) => `kobo.on("timeup", () => {\n${body(b)}});\n\n`;
  g.forBlock["ev_player_hit"] = (b) =>
    `world.afterEvents.entityHitEntity.subscribe((ev) => {\n  if (!isPlayer(ev.hitEntity)) return;\n  setCtx(ev.hitEntity, undefined, undefined, isPlayer(ev.damagingEntity) ? ev.damagingEntity : undefined);\n${body(b)}});\n\n`;
  g.forBlock["ev_player_die"] = (b) =>
    `world.afterEvents.entityDie.subscribe((ev) => {\n  if (!isPlayer(ev.deadEntity)) return;\n  const by = ev.damageSource.damagingEntity;\n  setCtx(ev.deadEntity, undefined, undefined, isPlayer(by) ? by : undefined);\n${body(b)}});\n\n`;
  g.forBlock["ev_shot_player"] = (b) =>
    `world.afterEvents.projectileHitEntity.subscribe((ev) => {\n  const hit = ev.getEntityHit()?.entity;\n  if (!isPlayer(hit)) return;\n  setCtx(hit, ev.dimension, undefined, isPlayer(ev.source) ? ev.source : undefined);\n${body(b)}});\n\n`;
  g.forBlock["ev_shot_block"] = (b) =>
    `world.afterEvents.projectileHitBlock.subscribe((ev) => {\n  if (!isPlayer(ev.source)) return;\n  setCtx(ev.source, ev.dimension, ev.getBlockHit().block.location);\n${body(b)}});\n\n`;
  g.forBlock["ev_enter"] = (b) => `kobo.onEnter(${place(b)}, () => {\n${body(b)}});\n\n`;
  g.forBlock["ev_below"] = (b) => `kobo.onBelow(${place(b)}, ${Number(b.getFieldValue("N"))}, () => {\n${body(b)}});\n\n`;
  g.forBlock["ev_break_at"] = (b) => `kobo.onBreakAt(${place(b)}, () => {\n${body(b)}});\n\n`;
  g.forBlock["act_game_start"] = () => `kobo.startGame();\n`;
  g.forBlock["act_game_end"] = () => `kobo.endGame();\n`;
  g.forBlock["act_time_limit"] = (b) => `kobo.timeLimit(${v(b, "SEC", "60")});\n`;
  g.forBlock["act_each"] = (b) => `kobo.each(${team(b)}, () => {\n${body(b)}});\n`;
  g.forBlock["act_split"] = () => `kobo.splitTeams();\n`;
  g.forBlock["act_pick_oni"] = (b) => `kobo.pickOni(${Number(b.getFieldValue("N"))});\n`;
  g.forBlock["act_set_team"] = (b) => `kobo.setTeam(${team(b)});\n`;
  g.forBlock["act_point"] = (b) => `kobo.addPoint(${q(b.getFieldValue("WHO"))}, ${v(b, "N", "1")});\n`;
  g.forBlock["act_point_reset"] = () => `kobo.resetPoints();\n`;
  g.forBlock["act_ranking"] = () => `kobo.ranking();\n`;
  g.forBlock["act_set_place"] = (b) => `kobo.setPlace(${place(b)}, ${xyz(b)});\n`;
  g.forBlock["act_warp"] = (b) => `kobo.warp(${place(b)});\n`;
  g.forBlock["val_running"] = () => ["kobo.running()", Order.FUNCTION_CALL];
  g.forBlock["val_time_left"] = () => ["kobo.timeLeft()", Order.FUNCTION_CALL];
  g.forBlock["val_point"] = () => ["kobo.point()", Order.FUNCTION_CALL];
  g.forBlock["val_is_team"] = (b) => [`kobo.isTeam(${team(b)})`, Order.FUNCTION_CALL];
  g.forBlock["val_team_count"] = (b) => [`kobo.teamCount(${team(b)})`, Order.FUNCTION_CALL];
  g.forBlock["val_has_place"] = (b) => [`kobo.hasPlace(${place(b)})`, Order.FUNCTION_CALL];

  // 第3弾
  const nm = (b: Blockly.Block) => q(String(b.getFieldValue("NAME")));
  const who = (b: Blockly.Block) => q(b.getFieldValue("WHO"));
  g.forBlock["act_var_add"] = (b) => `kobo.addVar(${who(b)}, ${nm(b)}, ${v(b, "N", "1")});\n`;
  g.forBlock["act_var_set"] = (b) => `kobo.setVar(${who(b)}, ${nm(b)}, ${v(b, "N", "0")});\n`;
  g.forBlock["val_var"] = (b) => [`kobo.getVar(${nm(b)})`, Order.FUNCTION_CALL];
  g.forBlock["val_other_is_team"] = (b) => [`kobo.otherIsTeam(${team(b)})`, Order.FUNCTION_CALL];
  g.forBlock["act_floor_at"] = (b) => `kobo.floorAt(${place(b)}, ${id(b)}, ${Number(b.getFieldValue("SIZE"))});\n`;
  g.forBlock["act_disguise"] = (b) => `kobo.disguise(${id(b)});\n`;
  g.forBlock["act_undisguise"] = () => `kobo.undisguise();\n`;
  g.forBlock["val_disguised"] = () => ["kobo.isDisguised()", Order.FUNCTION_CALL];
  g.forBlock["ev_found"] = (b) => `kobo.onFound(() => {\n${body(b)}});\n\n`;
  g.forBlock["ev_step_on"] = (b) => `kobo.onStep(${id(b)}, () => {\n${body(b)}});\n\n`;
  g.forBlock["ev_mob_enter"] = (b) => `kobo.onMobEnter(${id(b)}, ${place(b)}, ${Number(b.getFieldValue("R"))}, () => {\n${body(b)}});\n\n`;
  // 第4弾
  g.forBlock["act_paint"] = (b) => `kobo.paint(${id(b)}, ${Number(b.getFieldValue("SIZE"))});\n`;
  g.forBlock["act_paint_team"] = (b) => `kobo.paintTeam(${Number(b.getFieldValue("SIZE"))});\n`;
  g.forBlock["val_count_blocks"] = (b) => [`kobo.countBlocks(${place(b)}, ${Number(b.getFieldValue("SIZE"))}, ${id(b)})`, Order.FUNCTION_CALL];
  g.forBlock["val_item_count"] = (b) => [`kobo.itemCount(${id(b)})`, Order.FUNCTION_CALL];
  g.forBlock["act_throw"] = (b) => {
    const f = (k: string) => q(String(b.getFieldValue(k)));
    return `kobo.throwMob(${id(b)}, ${f("PLACE")}, ${f("PLACE2")}, ${v(b, "N", "2")});\n`;
  };
  g.forBlock["act_throw_look"] = (b) => `kobo.throwLook(${id(b)}, ${v(b, "N", "1")});\n`;
  g.forBlock["ev_mob_land"] = (b) => `kobo.onMobLand(${id(b)}, () => {\n${body(b)}});\n\n`;
  g.forBlock["act_remove_this"] = () => `kobo.removeThis();\n`;
  g.forBlock["val_distance"] = (b) => [`kobo.distance(${place(b)})`, Order.FUNCTION_CALL];
  g.forBlock["val_has_owner"] = () => ["(ctx.player !== undefined)", Order.ATOMIC];
  // 第5弾
  g.forBlock["act_board"] = (b) => `kobo.buildBoard(${Number(b.getFieldValue("SIDE"))});\n`;
  g.forBlock["act_move"] = (b) => `kobo.move(${v(b, "N", "1")});\n`;
  g.forBlock["act_go_square"] = (b) => `kobo.goSquare(${v(b, "N", "0")});\n`;
  g.forBlock["ev_land"] = (b) => `kobo.onLand(${q(b.getFieldValue("COLOR"))}, () => {\n${body(b)}});\n\n`;
  g.forBlock["act_move_star"] = () => `kobo.moveStar();\n`;
  g.forBlock["act_start_turns"] = () => `kobo.startTurns();\n`;
  g.forBlock["act_next_turn"] = () => `kobo.nextTurn();\n`;
  g.forBlock["ev_turn"] = (b) => `kobo.on("turn", () => {\n${body(b)}});\n\n`;
  g.forBlock["ev_round_end"] = (b) => `kobo.on("roundEnd", () => {\n${body(b)}});\n\n`;
  g.forBlock["val_round"] = () => ["kobo.round()", Order.FUNCTION_CALL];
  g.forBlock["act_menu"] = (b) => {
    const items = [1, 2, 3]
      .map((k) => [String(b.getFieldValue("B" + k)).trim(), g.statementToCode(b, "DO" + k)] as const)
      .filter(([label]) => label);
    const labels = items.map(([l]) => q(l)).join(", ");
    const fns = items.map(([, code]) => `() => {\n${g.prefixLines(code, g.INDENT)}${g.INDENT}}`).join(", ");
    return `kobo.menu(${v(b, "TITLE", "''")}, [${labels}], [${fns}]);\n`;
  };
  g.forBlock["act_ask"] = (b) =>
    `kobo.ask(${v(b, "TEXT", "''")}, () => {\n${g.statementToCode(b, "YES")}}, () => {\n${g.statementToCode(b, "NO")}});\n`;
  g.forBlock["act_place_at"] = (b) =>
    `kobo.placeAt(${place(b)}, ${id(b)}, ${v(b, "X", "0")}, ${v(b, "Y", "0")}, ${v(b, "Z", "0")});\n`;
  g.forBlock["act_warp_face"] = (b) => `kobo.warpFace(${place(b)}, ${q(String(b.getFieldValue("PLACE2")))});\n`;
  g.forBlock["act_kick"] = (b) => `kobo.kick(${v(b, "N", "1")});\n`;
  g.forBlock["act_remove_mobs"] = (b) => `kobo.removeMobs(${id(b)});\n`;
  g.forBlock["act_spawn_at"] = (b) => `kobo.spawnAt(${id(b)}, ${place(b)});\n`;
  g.forBlock["act_fill"] = (b) => {
    const n = (k: string) => Number(b.getFieldValue(k));
    return `kobo.fill(${id(b)}, ${n("X1")}, ${n("Y1")}, ${n("Z1")}, ${n("X2")}, ${n("Y2")}, ${n("Z2")});\n`;
  };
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
      contents: EVENT_TYPES.filter((x) => defs[x].colour === COLORS.event).map((x) => b(x)),
    },
    {
      kind: "category", name: "うごき", colour: COLORS.action,
      contents: [
        b("act_message", { TEXT: t("こんにちは！") }),
        b("act_say", { TEXT: t("ひみつだよ") }),
        b("act_title", { TEXT: t("レベルアップ！") }),
        b("act_sound"),
        b("act_particle"),
        b("act_actionbar", { TEXT: t("がんばれ！") }),
        b("act_wait", { SEC: n(1) }),
      ],
    },
    {
      kind: "category", name: "せかい", colour: COLORS.world,
      contents: [
        b("act_explode", { POWER: n(3) }),
        b("act_lightning"),
        b("act_spawn", { N: n(1) }),
        b("act_spawn_at"),
        b("act_kick", { N: n(1) }),
        b("act_throw", { N: n(2) }),
        b("act_remove_mobs"),
        b("act_remove_this"),
        b("act_place"),
        b("act_place_at", { X: n(0), Y: n(0), Z: n(0) }),
        b("act_place_random"),
        b("act_fill"),
        b("act_paint"),
        b("act_room"),
        b("act_floor"),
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
        b("act_give_random", { N: n(1) }),
        b("act_throw_look", { N: n(1) }),
        b("val_item_count"),
        b("act_jump", { N: n(5) }),
        b("act_knockback", { N: n(2) }),
        b("act_heal"),
        b("act_clear_inv"),
        b("act_gamemode"),
        b("val_name"),
        b("val_other_name"),
        b("val_sneak"),
        b("val_height"),
        b("val_count"),
      ],
    },
    {
      kind: "category", name: "ゲーム", colour: COLORS.game,
      contents: [
        { kind: "label", text: "ゲームの流れ" },
        b("act_game_start"),
        b("act_time_limit", { SEC: n(60) }),
        b("act_game_end"),
        b("ev_game_start"),
        b("ev_time_up"),
        b("ev_game_end"),
        b("val_running"),
        b("val_time_left"),
        { kind: "label", text: "みんな・チーム" },
        b("act_each"),
        b("act_split"),
        b("act_pick_oni"),
        b("act_set_team"),
        b("val_is_team"),
        b("val_team_count"),
        b("val_other_is_team"),
        { kind: "label", text: "プレイヤーごとの数（ストック・ラップなど）" },
        b("act_var_add", { N: n(1) }),
        b("act_var_set", { N: n(0) }),
        b("val_var"),
        { kind: "label", text: "ポイント" },
        b("act_point", { N: n(1) }),
        b("act_point_reset"),
        b("act_ranking"),
        b("val_point"),
        { kind: "label", text: "場所" },
        b("act_set_place"),
        b("act_warp"),
        b("ev_enter"),
        b("ev_below"),
        b("ev_break_at"),
        b("ev_mob_enter"),
        b("ev_mob_land"),
        b("val_has_owner"),
        b("val_distance"),
        b("act_warp_face"),
        b("act_floor_at"),
        b("val_has_place"),
        { kind: "label", text: "バトル" },
        b("ev_player_hit"),
        b("ev_player_die"),
        b("ev_shot_player"),
        b("ev_shot_block"),
        { kind: "label", text: "すごろく・じゅんばん" },
        b("act_board"),
        b("act_move", { N: n(3) }),
        b("act_go_square", { N: n(0) }),
        b("ev_land"),
        b("act_move_star"),
        b("act_start_turns"),
        b("act_next_turn"),
        b("ev_turn"),
        b("ev_round_end"),
        b("val_round"),
        { kind: "label", text: "ボタンメニュー" },
        b("act_menu", { TITLE: t("どうする？") }),
        b("act_ask", { TEXT: t("スターを買う？") }),
        { kind: "label", text: "ぬりバトル" },
        b("act_paint_team"),
        b("val_count_blocks"),
        { kind: "label", text: "かくれんぼ" },
        b("act_disguise"),
        b("act_undisguise"),
        b("ev_found"),
        b("val_disguised"),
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
