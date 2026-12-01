// プロジェクト（作品）のデータ構造と、保存・読み込み

export type ElementKind = "item" | "block" | "mob";

export interface ItemProps {
  stack: number;        // 何個まで重ねられるか
  glint: boolean;       // キラキラ光る
  food: boolean;        // 食べられる
  handEquipped: boolean; // 剣のように手に持つ
}

export interface BlockProps {
  seconds: number;      // こわすのにかかる秒数
  light: number;        // 明るさ 0〜15
}

export interface MobProps {
  hp: number;
  speed: number;        // 0.1〜0.5
  hostile: boolean;     // こうげきしてくる
  attack: number;
  scale: number;        // 大きさ
  shape: "cube" | "tall";
  still?: boolean;      // じっとしている（ボールなど）
}

export interface KoboElement {
  kind: ElementKind;
  id: string;           // 英数字のID（例: ruby）
  name: string;         // 日本語の名前
  pixels: string[];     // 16x16 = 256マス。"" は透明
  item?: ItemProps;
  block?: BlockProps;
  mob?: MobProps;
}

export interface KoboProject {
  title: string;
  namespace: string;    // アドオンのID前半（kobo:ruby の kobo）
  uuids: { bp: string; rp: string; data: string; script: string; res: string };
  version: number;      // アドオンを作るたびに1ずつ増える
  elements: KoboElement[];
  workspace: object | null; // Blocklyのブロック配置
}

export const SIZE = 16;

export function uuid(): string {
  return crypto.randomUUID();
}

export function blankPixels(): string[] {
  return Array(SIZE * SIZE).fill("");
}

export function defaultProps(kind: ElementKind): Partial<KoboElement> {
  if (kind === "item") return { item: { stack: 64, glint: false, food: false, handEquipped: false } };
  if (kind === "block") return { block: { seconds: 1, light: 0 } };
  return { mob: { hp: 10, speed: 0.25, hostile: false, attack: 3, scale: 1, shape: "cube" } };
}

export const KIND_LABEL: Record<ElementKind, string> = {
  item: "アイテム",
  block: "ブロック",
  mob: "モブ",
};

// ---- お手本の絵（文字で描いて、色に変換） ----
export function drawFromRows(rows: string[], colors: Record<string, string>): string[] {
  const px = blankPixels();
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (colors[ch]) px[y * SIZE + x] = colors[ch];
    });
  });
  return px;
}

const RUBY = drawFromRows(
  [
    "................",
    "................",
    "................",
    ".....aaaaaa.....",
    "....abbbbbba....",
    "...abwbbbbbba...",
    "..abwbbbbbbbba..",
    "..abbbbbbbbbba..",
    "...acccccccca...",
    "....acccccca....",
    ".....acccca.....",
    "......acca......",
    ".......aa.......",
    "................",
    "................",
    "................",
  ],
  { a: "#5a0f1e", b: "#e0284a", c: "#a8162f", w: "#ffd0da" },
);

const RUBY_BLOCK = drawFromRows(
  [
    "aaaaaaaaaaaaaaaa",
    "abbbbbbbbbbbbbba",
    "abwwbbbbbbbbbcba",
    "abwbbbbbbbbbbcba",
    "abbbbbbbbbbbbcba",
    "abbbbbcbbbbbbcba",
    "abbbbcwcbbbbbcba",
    "abbbbbcbbbbbbcba",
    "abbbbbbbbbcbbcba",
    "abbbbbbbbcwcbcba",
    "abbbbbbbbbcbbcba",
    "abbbbbbbbbbbbcba",
    "abbbbbbbbbbbbcba",
    "abcccccccccccbba",
    "abbbbbbbbbbbbbba",
    "aaaaaaaaaaaaaaaa",
  ],
  { a: "#5a0f1e", b: "#d1203f", c: "#a8162f", w: "#ffb3c1" },
);

const FIRE_SLIME = drawFromRows(
  [
    "aaaaaaaaaaaaaaaa",
    "abbbbbbbbbbbbbba",
    "abbbcbbbbbbcbbba",
    "abbbbbbbbbbbbbba",
    "abbbbbbbbbbbbbba",
    "abbwwwbbbbwwwbba",
    "abbwkwbbbbwkwbba",
    "abbwwwbbbbwwwbba",
    "abbbbbbbbbbbbbba",
    "abbbbbbbbbbbbbba",
    "abbbbkkkkkkbbbba",
    "abbbbbkrrkbbbbba",
    "abbbbbbbbbbbbbba",
    "abcbbbbbbbbbbcba",
    "abbbbbbbbbbbbbba",
    "aaaaaaaaaaaaaaaa",
  ],
  { a: "#b33c00", b: "#ff8a1f", c: "#ffd23f", w: "#ffffff", k: "#2b1300", r: "#e0284a" },
);

// 最初に表示するお手本プロジェクト
export function sampleProject(): KoboProject {
  return {
    title: "はじめてのアドオン",
    namespace: "kobo",
    uuids: { bp: uuid(), rp: uuid(), data: uuid(), script: uuid(), res: uuid() },
    version: 0,
    elements: [
      { kind: "item", id: "ruby", name: "かみなりルビー", pixels: RUBY, item: { stack: 16, glint: true, food: false, handEquipped: false } },
      { kind: "block", id: "ruby_block", name: "ルビーブロック", pixels: RUBY_BLOCK, block: { seconds: 2, light: 10 } },
      { kind: "mob", id: "fire_slime", name: "ひのたまスライム", pixels: FIRE_SLIME, mob: { hp: 12, speed: 0.25, hostile: true, attack: 2, scale: 1, shape: "cube" } },
    ],
    workspace: null, // null のときは main.ts がお手本のブロックを置く
  };
}

const STORAGE_KEY = "addon-kobo-project";

export function saveLocal(p: KoboProject) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    /* 保存できない環境では何もしない */
  }
}

export function loadLocal(): KoboProject | null {
  try {
    const s = localStorage.getItem(STORAGE_KEY);
    return s ? (JSON.parse(s) as KoboProject) : null;
  } catch {
    return null;
  }
}

export function fullId(p: KoboProject, e: KoboElement) {
  return `${p.namespace}:${e.id}`;
}
