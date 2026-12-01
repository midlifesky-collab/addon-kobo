// 作品をマイクラ統合版のアドオン（.mcaddon）にする
import JSZip from "jszip";
import { type KoboProject, type KoboElement, SIZE, fullId } from "./project";
import { DISGUISES } from "./catalog";

export const MIN_ENGINE = [1, 21, 90];
export const SCRIPT_API = "2.0.0";

/** 画像はあとでPNGにするので、絵のデータのまま入れておく */
export type FileContent = string | { pixels: string[]; scale: number };

const json = (o: unknown) => JSON.stringify(o, null, 2);
const hasAlpha = (e: KoboElement) => e.pixels.some((p) => !p);

function averageColor(pixels: string[]): string {
  const cs = pixels.filter(Boolean).map((h) => parseInt(h.slice(1), 16));
  if (!cs.length) return "#888888";
  const avg = (sh: number) => Math.round(cs.reduce((s, c) => s + ((c >> sh) & 255), 0) / cs.length);
  return "#" + [16, 8, 0].map((sh) => avg(sh).toString(16).padStart(2, "0")).join("");
}

function darker(hex: string): string {
  const c = parseInt(hex.slice(1), 16);
  return "#" + [16, 8, 0].map((sh) => Math.round(((c >> sh) & 255) * 0.5).toString(16).padStart(2, "0")).join("");
}

// ---------- アイテム ----------
function itemJson(p: KoboProject, e: KoboElement) {
  const o = e.item!;
  const components: Record<string, unknown> = {
    "minecraft:icon": `${p.namespace}_${e.id}`,
    "minecraft:display_name": { value: e.name },
    "minecraft:max_stack_size": o.stack,
  };
  if (o.glint) components["minecraft:glint"] = true;
  if (o.handEquipped) components["minecraft:hand_equipped"] = true;
  if (o.food) {
    components["minecraft:food"] = { nutrition: 4, saturation_modifier: 0.6, can_always_eat: true };
    components["minecraft:use_animation"] = "eat";
    components["minecraft:use_modifiers"] = { use_duration: 1.6, movement_modifier: 0.35 };
  }
  return {
    format_version: "1.21.60",
    "minecraft:item": {
      description: { identifier: fullId(p, e), menu_category: { category: "items" } },
      components,
    },
  };
}

// ---------- ブロック ----------
function blockJson(p: KoboProject, e: KoboElement) {
  const o = e.block!;
  return {
    format_version: "1.21.60",
    "minecraft:block": {
      description: { identifier: fullId(p, e), menu_category: { category: "construction" } },
      components: {
        "minecraft:display_name": e.name,
        "minecraft:geometry": "minecraft:geometry.full_block",
        "minecraft:material_instances": {
          "*": { texture: `${p.namespace}_${e.id}`, render_method: hasAlpha(e) ? "alpha_test" : "opaque" },
        },
        "minecraft:destructible_by_mining": { seconds_to_destroy: o.seconds },
        "minecraft:destructible_by_explosion": { explosion_resistance: o.seconds * 3 },
        "minecraft:light_emission": o.light,
      },
    },
  };
}

// ---------- モブ ----------
function mobBehavior(p: KoboProject, e: KoboElement) {
  const o = e.mob!;
  const size = o.shape === "tall" ? { width: 0.6, height: 1.25 } : { width: 0.6, height: 0.6 };
  const components: Record<string, unknown> = {
    "minecraft:type_family": { family: [p.namespace, "mob", o.hostile ? "monster" : "kobo_friend"] },
    "minecraft:health": { value: o.hp, max: o.hp },
    "minecraft:collision_box": { width: size.width * o.scale, height: size.height * o.scale },
    "minecraft:scale": { value: o.scale },
    "minecraft:physics": {},
    "minecraft:pushable": { is_pushable: true, is_pushable_by_piston: true },
    "minecraft:breathable": { total_supply: 15, suffocate_time: 0 },
    "minecraft:nameable": {},
  };
  if (o.still) {
    // じっとしているモブ（ボールなど）：自分では動かないが、たたかれたりおされたりすると動く
    return {
      format_version: "1.21.0",
      "minecraft:entity": {
        description: { identifier: fullId(p, e), is_spawnable: true, is_summonable: true },
        components: { ...components, "minecraft:movement": { value: 0 } },
      },
    };
  }
  Object.assign(components, {
    "minecraft:movement": { value: o.speed },
    "minecraft:movement.basic": {},
    "minecraft:jump.static": {},
    "minecraft:navigation.walk": { can_walk: true, avoid_water: true, avoid_damage_blocks: true },
    "minecraft:behavior.float": { priority: 0 },
    "minecraft:behavior.random_stroll": { priority: 6, speed_multiplier: 1 },
    "minecraft:behavior.look_at_player": { priority: 7, look_distance: 6 },
    "minecraft:behavior.random_look_around": { priority: 8 },
  });
  if (o.hostile) {
    Object.assign(components, {
      "minecraft:attack": { damage: o.attack },
      "minecraft:behavior.hurt_by_target": { priority: 1 },
      "minecraft:behavior.melee_attack": { priority: 2, speed_multiplier: 1.2, track_target: true },
      "minecraft:behavior.nearest_attackable_target": {
        priority: 3,
        entity_types: [{ filters: { test: "is_family", subject: "other", value: "player" }, max_dist: 16 }],
      },
    });
  } else {
    components["minecraft:behavior.panic"] = { priority: 1, speed_multiplier: 1.4 };
  }
  return {
    format_version: "1.21.0",
    "minecraft:entity": {
      description: { identifier: fullId(p, e), is_spawnable: true, is_summonable: true },
      components,
    },
  };
}

function mobClient(p: KoboProject, e: KoboElement) {
  const base = averageColor(e.pixels);
  return {
    format_version: "1.10.0",
    "minecraft:client_entity": {
      description: {
        identifier: fullId(p, e),
        materials: { default: "entity_alphatest" },
        textures: { default: `textures/entity/${p.namespace}_${e.id}` },
        geometry: { default: `geometry.${p.namespace}.${e.id}` },
        render_controllers: ["controller.render.default"],
        spawn_egg: { base_color: base, overlay_color: darker(base) },
      },
    },
  };
}

/** どの面にも描いた絵がそのまま貼られる立方体 */
function cube(origin: number[], size: number[]) {
  const face = { uv: [0, 0], uv_size: [SIZE, SIZE] };
  return {
    origin,
    size,
    uv: { north: face, south: face, east: face, west: face, up: face, down: face },
  };
}

function mobGeometry(p: KoboProject, e: KoboElement) {
  const tall = e.mob!.shape === "tall";
  const bones = tall
    ? [
        { name: "body", pivot: [0, 0, 0], cubes: [cube([-4, 0, -2], [8, 12, 4])] },
        { name: "head", parent: "body", pivot: [0, 12, 0], cubes: [cube([-4, 12, -4], [8, 8, 8])] },
      ]
    : [{ name: "body", pivot: [0, 0, 0], cubes: [cube([-5, 0, -5], [10, 10, 10])] }];
  return {
    format_version: "1.12.0",
    "minecraft:geometry": [
      {
        description: {
          identifier: `geometry.${p.namespace}.${e.id}`,
          texture_width: SIZE,
          texture_height: SIZE,
          visible_bounds_width: 2,
          visible_bounds_height: 3,
          visible_bounds_offset: [0, 1, 0],
        },
        bones,
      },
    ],
  };
}

// ---------- 化けブロック（かくれんぼ用） ----------
function disguiseBehavior(id: string) {
  return {
    format_version: "1.21.0",
    "minecraft:entity": {
      description: { identifier: id, is_spawnable: false, is_summonable: true },
      components: {
        "minecraft:type_family": { family: ["kobo_disguise", "inanimate"] },
        "minecraft:collision_box": { width: 1, height: 1 },
        "minecraft:health": { value: 9999, max: 9999 },
        "minecraft:physics": { has_gravity: false, has_collision: false },
        "minecraft:pushable": { is_pushable: false, is_pushable_by_piston: false },
        "minecraft:knockback_resistance": { value: 1 },
        "minecraft:fire_immune": {},
      },
    },
  };
}

function disguiseClient(id: string, texture: string) {
  return {
    format_version: "1.10.0",
    "minecraft:client_entity": {
      description: {
        identifier: id,
        materials: { default: "entity_alphatest" },
        textures: { default: texture },
        geometry: { default: "geometry.kobo_disguise" },
        render_controllers: ["controller.render.default"],
      },
    },
  };
}

function disguiseGeometry() {
  return {
    format_version: "1.12.0",
    "minecraft:geometry": [
      {
        description: {
          identifier: "geometry.kobo_disguise",
          texture_width: SIZE,
          texture_height: SIZE,
          visible_bounds_width: 2,
          visible_bounds_height: 2,
          visible_bounds_offset: [0, 0.5, 0],
        },
        bones: [{ name: "block", pivot: [0, 0, 0], cubes: [cube([-8, 0, -8], [16, 16, 16])] }],
      },
    ],
  };
}

// ---------- 全体 ----------
export function buildAddonFiles(p: KoboProject, mainJs: string): Record<string, FileContent> {
  const ver = [1, 0, p.version];
  // zipの中のフォルダ名は英数字だけにする（日本語だと文字化けする環境があるため）
  const BP = `${p.namespace}_addon_BP/`;
  const RP = `${p.namespace}_addon_RP/`;
  const files: Record<string, FileContent> = {};
  const items = p.elements.filter((e) => e.kind === "item");
  const blocks = p.elements.filter((e) => e.kind === "block");
  const mobs = p.elements.filter((e) => e.kind === "mob");

  files[BP + "manifest.json"] = json({
    format_version: 2,
    header: {
      name: `${p.title} (BP)`,
      description: "アドオン工房で作りました",
      uuid: p.uuids.bp,
      version: ver,
      min_engine_version: MIN_ENGINE,
    },
    modules: [
      { type: "data", uuid: p.uuids.data, version: ver },
      { type: "script", language: "javascript", uuid: p.uuids.script, version: ver, entry: "scripts/main.js" },
    ],
    dependencies: [
      { module_name: "@minecraft/server", version: SCRIPT_API },
      // ボタンメニューを使うときだけ必要
      ...(mainJs.includes("@minecraft/server-ui") ? [{ module_name: "@minecraft/server-ui", version: SCRIPT_API }] : []),
      { uuid: p.uuids.rp, version: ver },
    ],
  });
  files[RP + "manifest.json"] = json({
    format_version: 2,
    header: {
      name: `${p.title} (RP)`,
      description: "アドオン工房で作りました",
      uuid: p.uuids.rp,
      version: ver,
      min_engine_version: MIN_ENGINE,
    },
    modules: [{ type: "resources", uuid: p.uuids.res, version: ver }],
    dependencies: [{ uuid: p.uuids.bp, version: ver }],
  });

  files[BP + "scripts/main.js"] = mainJs;

  // パックのアイコン（最初の作品の絵）
  const icon = p.elements[0]?.pixels;
  if (icon) {
    files[BP + "pack_icon.png"] = { pixels: icon, scale: 8 };
    files[RP + "pack_icon.png"] = { pixels: icon, scale: 8 };
  }

  const itemTex: Record<string, unknown> = {};
  const terrainTex: Record<string, unknown> = {};
  for (const e of items) {
    files[BP + `items/${e.id}.json`] = json(itemJson(p, e));
    files[RP + `textures/items/${p.namespace}_${e.id}.png`] = { pixels: e.pixels, scale: 1 };
    itemTex[`${p.namespace}_${e.id}`] = { textures: `textures/items/${p.namespace}_${e.id}` };
  }
  for (const e of blocks) {
    files[BP + `blocks/${e.id}.json`] = json(blockJson(p, e));
    files[RP + `textures/blocks/${p.namespace}_${e.id}.png`] = { pixels: e.pixels, scale: 1 };
    terrainTex[`${p.namespace}_${e.id}`] = { textures: `textures/blocks/${p.namespace}_${e.id}` };
  }
  for (const e of mobs) {
    files[BP + `entities/${e.id}.json`] = json(mobBehavior(p, e));
    files[RP + `entity/${e.id}.entity.json`] = json(mobClient(p, e));
    files[RP + `models/entity/${e.id}.geo.json`] = json(mobGeometry(p, e));
    files[RP + `textures/entity/${p.namespace}_${e.id}.png`] = { pixels: e.pixels, scale: 1 };
  }
  // 「化ける」ブロックを使っているときだけ、化けブロック用のモブを入れる
  if (mainJs.includes("kobo.disguise(")) {
    for (const [, id, texture] of DISGUISES) {
      const key = id.split(":")[1];
      files[BP + `entities/${key}.json`] = json(disguiseBehavior(id));
      files[RP + `entity/${key}.entity.json`] = json(disguiseClient(id, texture));
    }
    files[RP + "models/entity/kobo_disguise.geo.json"] = json(disguiseGeometry());
  }

  if (items.length)
    files[RP + "textures/item_texture.json"] = json({ resource_pack_name: p.namespace, texture_name: "atlas.items", texture_data: itemTex });
  if (blocks.length)
    files[RP + "textures/terrain_texture.json"] = json({ resource_pack_name: p.namespace, texture_name: "atlas.terrain", num_mip_levels: 0, padding: 0, texture_data: terrainTex });

  // モブの名前（日本語・英語どちらの設定でも同じ名前を出す）
  const lang = mobs
    .flatMap((e) => [
      `entity.${fullId(p, e)}.name=${e.name}`,
      `item.spawn_egg.entity.${fullId(p, e)}.name=${e.name}のスポーンエッグ`,
    ])
    .join("\n") + "\n";
  files[RP + "texts/languages.json"] = json(["ja_JP", "en_US"]);
  files[RP + "texts/ja_JP.lang"] = lang;
  files[RP + "texts/en_US.lang"] = lang;

  return files;
}

/** ブラウザで .mcaddon のファイルを作る */
export async function buildMcaddon(
  p: KoboProject,
  mainJs: string,
  toPng: (pixels: string[], scale: number) => Promise<Blob>,
): Promise<Blob> {
  const zip = new JSZip();
  for (const [path, content] of Object.entries(buildAddonFiles(p, mainJs))) {
    zip.file(path, typeof content === "string" ? content : await toPng(content.pixels, content.scale));
  }
  return zip.generateAsync({ type: "blob", mimeType: "application/octet-stream" });
}

/** IDとして使えるか（英小文字・数字・_ だけ） */
export function validId(id: string) {
  return /^[a-z][a-z0-9_]{0,31}$/.test(id);
}
