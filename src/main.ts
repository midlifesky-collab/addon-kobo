// アドオン工房：画面全体をつなぐファイル
import * as Blockly from "blockly";
import * as Ja from "blockly/msg/ja";
import "./style.css";
import { registerBlocks, toolbox, custom } from "./blocks";
import { generateUserCode, generateMainJs } from "./codegen";
import { buildMcaddon, validId } from "./exporter";
import { PixelEditor, pixelsToPng, pixelsToDataUrl } from "./pixel";
import { TEMPLATES } from "./templates";
import {
  type KoboProject, type KoboElement, type ElementKind,
  loadLocal, saveLocal, blankPixels, defaultProps, KIND_LABEL, fullId, uuid,
} from "./project";

Blockly.setLocale(Ja as unknown as Record<string, string>);
// 「関数」ではなく、子どもにわかりやすい「マイブロック」とよぶ
Blockly.Msg["PROCEDURES_DEFNORETURN_TITLE"] = "マイブロック";
Blockly.Msg["PROCEDURES_DEFRETURN_TITLE"] = "マイブロック";
Blockly.Msg["PROCEDURES_DEFNORETURN_PROCEDURE"] = "なにかする";
Blockly.Msg["PROCEDURES_DEFNORETURN_COMMENT"] = ""; // 自動で入る「この関数の説明…」をつけない
registerBlocks();

let project: KoboProject = loadLocal() ?? TEMPLATES[0].build();
let selected = 0;

// 自分で作ったものをブロックのメニューに出す
const optionsOf = (kind: ElementKind) => (): [string, string][] =>
  project.elements.filter((e) => e.kind === kind).map((e) => [e.name, fullId(project, e)]);
custom.items = optionsOf("item");
custom.blocks = optionsOf("block");
custom.mobs = optionsOf("mob");

// ---------------- ブロックの作業場 ----------------
const theme = Blockly.Theme.defineTheme("kobo", {
  name: "kobo",
  base: Blockly.Themes.Classic,
  startHats: true,
  fontStyle: { family: "'M PLUS Rounded 1c', 'Hiragino Maru Gothic ProN', 'Meiryo', sans-serif", size: 12 },
  componentStyles: { workspaceBackgroundColour: "#f6f7fb", toolboxBackgroundColour: "#ffffff" },
});

const ws = Blockly.inject("blockly", {
  toolbox,
  theme,
  renderer: "zelos", // Scratchに近い見た目
  media: "./media/", // ネットにつながなくても動くように、Blocklyの画像・音を同じ場所に置く
  trashcan: true,
  zoom: { controls: true, wheel: true, startScale: 0.8 },
  grid: { spacing: 24, length: 2, colour: "#e3e5ee", snap: true },
  move: { scrollbars: true, drag: true, wheel: true },
});

function loadWorkspace() {
  ws.clear();
  Blockly.serialization.workspaces.load(project.workspace ?? TEMPLATES[0].build().workspace!, ws);
}

let saveTimer = 0;
function save() {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    project.workspace = Blockly.serialization.workspaces.save(ws);
    saveLocal(project);
  }, 300);
}

ws.addChangeListener((e) => {
  if (e.isUiEvent) return;
  save();
  if (codePanel.classList.contains("open")) showCode();
});

// ---------------- コード表示 ----------------
const codePanel = document.getElementById("code-panel")!;
const codeEl = document.getElementById("code")!;
function showCode() {
  codeEl.textContent = generateUserCode(ws) || "// まだ「できごと」のブロックがありません";
}
document.getElementById("btn-code")!.onclick = () => {
  codePanel.classList.toggle("open");
  showCode();
  Blockly.svgResize(ws);
};
document.getElementById("btn-code-close")!.onclick = () => {
  codePanel.classList.remove("open");
  Blockly.svgResize(ws);
};

// ---------------- タブ ----------------
document.querySelectorAll<HTMLButtonElement>(".tab").forEach((tab) => {
  tab.onclick = () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("on", t === tab));
    document.querySelectorAll(".pane").forEach((p) => p.classList.toggle("on", p.id === "tab-" + tab.dataset.tab));
    if (tab.dataset.tab === "program") {
      Blockly.svgResize(ws);
      ws.refreshToolboxSelection();
    } else renderParts();
  };
});

// ---------------- アイテム・ブロック・モブ ----------------
const partsEl = document.getElementById("parts")!;
const editorEl = document.getElementById("part-editor")!;
const ICON: Record<ElementKind, string> = { item: "💎", block: "🧱", mob: "👾" };

function renderParts() {
  partsEl.innerHTML = "";
  project.elements.forEach((e, i) => {
    const li = document.createElement("li");
    li.className = "part" + (i === selected ? " on" : "");
    li.innerHTML = `<img src="${pixelsToDataUrl(e.pixels)}" alt=""><div><b></b><small>${ICON[e.kind]} ${KIND_LABEL[e.kind]}</small></div>`;
    li.querySelector("b")!.textContent = e.name;
    li.onclick = () => { selected = i; renderParts(); };
    partsEl.appendChild(li);
  });
  renderEditor();
}

function uniqueId(kind: ElementKind) {
  let n = 1;
  while (project.elements.some((e) => e.id === `${kind}${n}`)) n++;
  return `${kind}${n}`;
}

document.querySelectorAll<HTMLButtonElement>("[data-add]").forEach((btn) => {
  btn.onclick = () => {
    const kind = btn.dataset.add as ElementKind;
    const id = uniqueId(kind);
    const el = { kind, id, name: `あたらしい${KIND_LABEL[kind]}`, pixels: blankPixels(), ...defaultProps(kind) } as KoboElement;
    project.elements.push(el);
    selected = project.elements.length - 1;
    saveLocal(project);
    renderParts();
  };
});

let pixelEditor: PixelEditor | null = null;

function field(label: string, html: string) {
  return `<label class="field"><span>${label}</span>${html}</label>`;
}

function renderEditor() {
  const e = project.elements[selected];
  if (!e) {
    editorEl.innerHTML = `<p class="empty">左の「＋」から作ってみよう！</p>`;
    return;
  }
  let props = "";
  if (e.item) {
    props = `
      ${field("重ねられる数", `<select data-p="item.stack"><option>1</option><option>16</option><option>64</option></select>`)}
      ${field("キラキラ光る", `<input type="checkbox" data-p="item.glint">`)}
      ${field("食べられる", `<input type="checkbox" data-p="item.food">`)}
      ${field("剣みたいに持つ", `<input type="checkbox" data-p="item.handEquipped">`)}`;
  } else if (e.block) {
    props = `
      ${field("かたさ（こわす秒数）", `<input type="number" min="0" max="30" step="0.5" data-p="block.seconds">`)}
      ${field("明るさ（0〜15）", `<input type="range" min="0" max="15" data-p="block.light">`)}`;
  } else if (e.mob) {
    props = `
      ${field("形", `<select data-p="mob.shape"><option value="cube">キューブ</option><option value="tall">のっぽ</option></select>`)}
      ${field("体力（HP）", `<input type="number" min="1" max="500" data-p="mob.hp">`)}
      ${field("はやさ", `<input type="range" min="0.1" max="0.5" step="0.05" data-p="mob.speed">`)}
      ${field("大きさ", `<input type="range" min="0.5" max="3" step="0.25" data-p="mob.scale">`)}
      ${field("うごき", `<select data-p="mob.still"><option value="false">歩きまわる</option><option value="true">じっとしている（ボールなど）</option></select>`)}
      ${field("せいかく", `<select data-p="mob.hostile"><option value="false">なかよし（にげる）</option><option value="true">こうげきしてくる</option></select>`)}
      ${field("こうげき力", `<input type="number" min="1" max="20" data-p="mob.attack">`)}`;
  }
  editorEl.innerHTML = `
    <div class="ed-head">
      <h2>${ICON[e.kind]} ${KIND_LABEL[e.kind]}をつくる</h2>
      <button class="danger small" id="btn-del">けす</button>
    </div>
    <div class="ed-grid">
      <div>
        <div id="px"></div>
        <p class="hint">${e.kind === "mob" ? "モブは、この絵がからだの全部の面にはられます" : "16×16マスの絵をかこう。白いチェックのマスは透明です"}</p>
      </div>
      <div class="props">
        ${field("名前", `<input type="text" maxlength="20" data-p="name">`)}
        ${field("ID（英小文字）", `<input type="text" maxlength="32" data-p="id">`)}
        <p class="id-note">マイクラでのID：<code>${fullId(project, e)}</code></p>
        ${props}
      </div>
    </div>`;

  pixelEditor = new PixelEditor(editorEl.querySelector("#px")!, 22);
  pixelEditor.load(e.pixels);
  pixelEditor.onChange = (px) => {
    e.pixels = px;
    saveLocal(project);
    const img = partsEl.children[selected]?.querySelector("img");
    if (img) img.src = pixelsToDataUrl(px);
  };

  editorEl.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-p]").forEach((input) => {
    const path = input.dataset.p!.split(".");
    const target = (path.length === 2 ? (e as unknown as Record<string, Record<string, unknown>>)[path[0]] : e) as Record<string, unknown>;
    const key = path[path.length - 1];
    const cur = target[key];
    if (input instanceof HTMLInputElement && input.type === "checkbox") input.checked = Boolean(cur);
    else input.value = String(cur ?? false);

    input.onchange = () => {
      let value: unknown;
      if (input instanceof HTMLInputElement && input.type === "checkbox") value = input.checked;
      else if (input.type === "number" || input.type === "range" || key === "stack") value = Number(input.value);
      else if (key === "hostile" || key === "still") value = input.value === "true";
      else value = input.value.trim();

      if (key === "id") {
        const v = String(value);
        if (!validId(v) || project.elements.some((o) => o !== e && o.id === v)) {
          alert("IDは英小文字ではじめて、英小文字・数字・_ だけで書いてね（ほかと同じIDはだめ）");
          input.value = e.id;
          return;
        }
        renameReferences(fullId(project, e), `${project.namespace}:${v}`);
      }
      if (key === "name" && !value) { input.value = e.name; return; }
      target[key] = value;
      saveLocal(project);
      if (key === "name" || key === "id") renderParts();
    };
  });

  editorEl.querySelector<HTMLButtonElement>("#btn-del")!.onclick = () => {
    if (!confirm(`「${e.name}」をけしますか？`)) return;
    project.elements.splice(selected, 1);
    selected = Math.max(0, selected - 1);
    saveLocal(project);
    renderParts();
  };
}

/** IDを変えたら、ブロックの中の指定も新しいIDにする */
function renameReferences(oldId: string, newId: string) {
  const blocks = ws.getAllBlocks(false).filter((b) => b.getField("ID") && b.getFieldValue("ID") === oldId);
  const el = project.elements[selected];
  el.id = newId.split(":")[1];
  for (const b of blocks) b.setFieldValue(newId, "ID");
}

// ---------------- 上のボタン ----------------
const titleEl = document.getElementById("title") as HTMLInputElement;
titleEl.value = project.title;
titleEl.onchange = () => {
  project.title = titleEl.value.trim() || "なまえのないアドオン";
  titleEl.value = project.title;
  saveLocal(project);
};

function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

document.getElementById("btn-export")!.onclick = async () => {
  project.workspace = Blockly.serialization.workspaces.save(ws);
  project.version += 1;
  saveLocal(project);
  const blob = await buildMcaddon(project, generateMainJs(ws), pixelsToPng);
  const name = `${project.title}_v${project.version}.mcaddon`;
  download(blob, name);
  const dlg = document.getElementById("done") as HTMLDialogElement;
  dlg.querySelector(".file-name")!.textContent = name;
  dlg.showModal();
};

document.getElementById("btn-save")!.onclick = () => {
  project.workspace = Blockly.serialization.workspaces.save(ws);
  download(new Blob([JSON.stringify(project, null, 2)], { type: "application/json" }), `${project.title}.kobo.json`);
};

const fileInput = document.getElementById("file-open") as HTMLInputElement;
document.getElementById("btn-open")!.onclick = () => fileInput.click();
fileInput.onchange = async () => {
  const f = fileInput.files?.[0];
  if (!f) return;
  try {
    const p = JSON.parse(await f.text()) as KoboProject;
    if (!Array.isArray(p.elements) || !p.uuids) throw new Error("形式がちがいます");
    openProject(p);
  } catch (err) {
    alert("ひらけませんでした：" + err);
  }
  fileInput.value = "";
};

document.getElementById("btn-new")!.onclick = () => {
  if (!confirm("いまの作品をとじて、あたらしく作りますか？（先に「ほぞん」しておくと安心）")) return;
  openProject({
    title: "なまえのないアドオン",
    namespace: "kobo",
    uuids: { bp: uuid(), rp: uuid(), data: uuid(), script: uuid(), res: uuid() },
    version: 0,
    elements: [],
    workspace: { blocks: { languageVersion: 0, blocks: [] } },
  });
};

/** ブロックが重ならないように、2列にきれいにならべる */
function arrangeBlocks() {
  const tops = ws.getTopBlocks(true) as Blockly.BlockSvg[];
  const colY = [30, 30];
  const colX = [30, 0];
  const gap = 40;
  // まず左の列の幅を決める
  const left: Blockly.BlockSvg[] = [], right: Blockly.BlockSvg[] = [];
  for (const b of tops) {
    const h = b.getHeightWidth().height;
    const col = colY[0] <= colY[1] ? 0 : 1;
    (col === 0 ? left : right).push(b);
    colY[col] += h + gap;
  }
  colX[1] = 30 + Math.max(0, ...left.map((b) => b.getHeightWidth().width)) + 80;
  [left, right].forEach((list, col) => {
    let y = 30;
    for (const b of list) {
      const xy = b.getRelativeToSurfaceXY();
      b.moveBy(colX[col] - xy.x, y - xy.y);
      y += b.getHeightWidth().height + gap;
    }
  });
  // 左上から見えるようにする
  ws.scroll(0, 0);
}

function openProject(p: KoboProject, arrange = false) {
  project = p;
  selected = 0;
  titleEl.value = p.title;
  loadWorkspace();
  if (arrange) arrangeBlocks();
  saveLocal(project);
  renderParts();
}

// ---------------- テンプレート ----------------
const tplDialog = document.getElementById("templates") as HTMLDialogElement;
const tplList = document.getElementById("tpl-list")!;
TEMPLATES.forEach((t) => {
  const card = document.createElement("button");
  card.className = "tpl";
  card.innerHTML = `<span class="tpl-emoji">${t.emoji}</span><b>${t.name}</b><small>むずかしさ ${t.level}</small><p>${t.desc}</p>`;
  card.onclick = () => {
    if (!confirm(`「${t.name}」をひらきますか？\nいまの作品はとじられます（先に「ほぞん」しておくと安心）`)) return;
    tplDialog.close();
    document.querySelector<HTMLButtonElement>('.tab[data-tab="program"]')!.click(); // 先にプログラム画面にする（ならべるときに大きさを測るため）
    openProject(t.build(), true);
  };
  tplList.appendChild(card);
});
document.getElementById("btn-templates")!.onclick = () => tplDialog.showModal();

loadWorkspace();
if (!loadLocal()?.workspace) arrangeBlocks();
renderParts();
