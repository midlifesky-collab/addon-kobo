// マイクラにもともとあるもの（ブロックのメニューに出す一覧）
// [表示名, マイクラのID]

export type Option = [string, string];

export const VANILLA_ITEMS: Option[] = [
  ["ダイヤモンド", "minecraft:diamond"],
  ["りんご", "minecraft:apple"],
  ["金のりんご", "minecraft:golden_apple"],
  ["ぼう", "minecraft:stick"],
  ["鉄の剣", "minecraft:iron_sword"],
  ["ダイヤの剣", "minecraft:diamond_sword"],
  ["弓", "minecraft:bow"],
  ["矢", "minecraft:arrow"],
  ["パン", "minecraft:bread"],
  ["ケーキ", "minecraft:cake"],
  ["エメラルド", "minecraft:emerald"],
  ["雪玉", "minecraft:snowball"],
  ["ブレイズロッド", "minecraft:blaze_rod"],
];

export const VANILLA_BLOCKS: Option[] = [
  ["石", "minecraft:stone"],
  ["土", "minecraft:dirt"],
  ["草ブロック", "minecraft:grass_block"],
  ["オークの板", "minecraft:oak_planks"],
  ["ガラス", "minecraft:glass"],
  ["ダイヤモンドブロック", "minecraft:diamond_block"],
  ["金ブロック", "minecraft:gold_block"],
  ["TNT", "minecraft:tnt"],
  ["グロウストーン", "minecraft:glowstone"],
  ["オークの原木", "minecraft:oak_log"],
  ["砂", "minecraft:sand"],
  ["石炭鉱石", "minecraft:coal_ore"],
  ["鉄鉱石", "minecraft:iron_ore"],
  ["金鉱石", "minecraft:gold_ore"],
  ["ダイヤモンド鉱石", "minecraft:diamond_ore"],
  ["黒曜石", "minecraft:obsidian"],
  ["灰色のコンクリート", "minecraft:gray_concrete"],
  ["白いコンクリート", "minecraft:white_concrete"],
  ["オレンジのコンクリート", "minecraft:orange_concrete"],
  ["オークの葉", "minecraft:oak_leaves"],
  ["赤い羊毛", "minecraft:red_wool"],
  ["青い羊毛", "minecraft:blue_wool"],
  ["水", "minecraft:water"],
  ["溶岩", "minecraft:lava"],
  ["空気（けす）", "minecraft:air"],
];

export const VANILLA_MOBS: Option[] = [
  ["ブタ", "minecraft:pig"],
  ["ウシ", "minecraft:cow"],
  ["ニワトリ", "minecraft:chicken"],
  ["ヒツジ", "minecraft:sheep"],
  ["オオカミ", "minecraft:wolf"],
  ["ネコ", "minecraft:cat"],
  ["村人", "minecraft:villager_v2"],
  ["アイアンゴーレム", "minecraft:iron_golem"],
  ["ゾンビ", "minecraft:zombie"],
  ["スケルトン", "minecraft:skeleton"],
  ["クリーパー", "minecraft:creeper"],
  ["クモ", "minecraft:spider"],
];

export const EFFECTS: Option[] = [
  ["はやくなる", "speed"],
  ["ジャンプ力アップ", "jump_boost"],
  ["ふわふわ浮く", "levitation"],
  ["ゆっくり落ちる", "slow_falling"],
  ["回復する", "regeneration"],
  ["とうめいになる", "invisibility"],
  ["暗くても見える", "night_vision"],
  ["力が強くなる", "strength"],
  ["火に強くなる", "fire_resistance"],
  ["ほるのがはやい", "haste"],
  ["ダメージを受けない", "resistance"],
  ["目が見えない", "blindness"],
  ["おそくなる", "slowness"],
];

export const SOUNDS: Option[] = [
  ["レベルアップ", "random.levelup"],
  ["ピコン", "random.orb"],
  ["ばくはつ", "random.explode"],
  ["ネコ", "mob.cat.meow"],
  ["ドラゴンのほえる声", "mob.enderdragon.growl"],
  ["ベル", "note.bell"],
  ["ドア", "random.door_open"],
];

export const PARTICLES: Option[] = [
  ["ハート", "minecraft:heart_particle"],
  ["キラキラ", "minecraft:villager_happy"],
  ["ほのお", "minecraft:basic_flame_particle"],
  ["大ばくはつ", "minecraft:huge_explosion_emitter"],
  ["トーテム", "minecraft:totem_particle"],
  ["けむり", "minecraft:large_smoke_particle"],
];

export const WEATHERS: Option[] = [
  ["はれ", "clear"],
  ["雨", "rain"],
  ["かみなり", "thunder"],
];

export const TEAMS: Option[] = [
  ["みんな", "all"],
  ["赤チーム", "red"],
  ["青チーム", "blue"],
  ["鬼", "oni"],
  ["にげる人", "runner"],
  ["アウトの人", "out"],
];

// 化けられるブロック [表示名, モブのID, マイクラにもともとある絵]
export const DISGUISES: [string, string, string][] = [
  ["石", "kobo_d:disguise_stone", "textures/blocks/stone"],
  ["木の板", "kobo_d:disguise_planks", "textures/blocks/planks_oak"],
  ["干し草", "kobo_d:disguise_hay", "textures/blocks/hay_block_side"],
  ["本だな", "kobo_d:disguise_bookshelf", "textures/blocks/bookshelf"],
  ["丸石", "kobo_d:disguise_cobble", "textures/blocks/cobblestone"],
  ["レンガ", "kobo_d:disguise_brick", "textures/blocks/brick"],
];

export const GAMEMODES: Option[] = [
  ["アドベンチャー（こわせない）", "adventure"],
  ["サバイバル", "survival"],
  ["クリエイティブ", "creative"],
  ["見るだけ（スペクテイター）", "spectator"],
];

export const TIMES: Option[] = [
  ["朝", "sunrise"],
  ["昼", "noon"],
  ["夕方", "sunset"],
  ["夜", "night"],
];

// 色えんぴつ（ドット絵のパレット）
export const PALETTE = [
  "#000000", "#4a4a4a", "#9e9e9e", "#ffffff",
  "#5a0f1e", "#e0284a", "#ff8a1f", "#ffd23f",
  "#2e7d32", "#7cd13a", "#0d47a1", "#3fa9f5",
  "#6a1b9a", "#ff7ad9", "#6d4c41", "#d7a86e",
];
