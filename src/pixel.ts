// 16x16 のドット絵エディタ
import { SIZE } from "./project";
import { PALETTE } from "./catalog";

type Tool = "pen" | "eraser" | "fill" | "picker";

export class PixelEditor {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private pixels: string[] = [];
  private color = PALETTE[5];
  private tool: Tool = "pen";
  private drawing = false;
  private last: [number, number] | null = null; // 前に塗ったマス（すばやく動かしても線がつながるように）
  private cell: number;
  onChange: (pixels: string[]) => void = () => {};

  constructor(root: HTMLElement, cell = 20) {
    this.cell = cell;
    root.innerHTML = `
      <div class="px-wrap">
        <canvas class="px-canvas" width="${SIZE * cell}" height="${SIZE * cell}"></canvas>
        <div class="px-side">
          <div class="px-tools">
            <button data-tool="pen" class="on" title="ペン">✏️ ペン</button>
            <button data-tool="eraser" title="けしゴム">🧽 けす</button>
            <button data-tool="fill" title="ぬりつぶし">🪣 ぬる</button>
            <button data-tool="picker" title="色をひろう">💧 スポイト</button>
          </div>
          <div class="px-palette"></div>
          <label class="px-custom">じぶんの色 <input type="color" value="${this.color}"></label>
          <button class="px-clear">ぜんぶけす</button>
        </div>
      </div>`;
    this.canvas = root.querySelector("canvas")!;
    this.ctx = this.canvas.getContext("2d")!;

    const pal = root.querySelector(".px-palette")!;
    PALETTE.forEach((c) => {
      const s = document.createElement("button");
      s.className = "px-swatch";
      s.style.background = c;
      s.title = c;
      s.onclick = () => this.setColor(c);
      pal.appendChild(s);
    });
    const custom = root.querySelector<HTMLInputElement>(".px-custom input")!;
    custom.oninput = () => this.setColor(custom.value);

    root.querySelectorAll<HTMLButtonElement>("[data-tool]").forEach((btn) => {
      btn.onclick = () => {
        this.tool = btn.dataset.tool as Tool;
        root.querySelectorAll("[data-tool]").forEach((x) => x.classList.toggle("on", x === btn));
      };
    });
    root.querySelector<HTMLButtonElement>(".px-clear")!.onclick = () => {
      if (confirm("絵をぜんぶけしますか？")) {
        this.pixels.fill("");
        this.commit();
      }
    };

    this.canvas.addEventListener("pointerdown", (e) => {
      this.drawing = true;
      this.canvas.setPointerCapture(e.pointerId);
      this.apply(e);
    });
    this.canvas.addEventListener("pointermove", (e) => {
      if (this.drawing && (this.tool === "pen" || this.tool === "eraser")) this.apply(e);
    });
    const stop = () => {
      if (this.drawing) this.onChange([...this.pixels]);
      this.drawing = false;
      this.last = null;
    };
    this.canvas.addEventListener("pointerup", stop);
    this.canvas.addEventListener("pointercancel", stop);
    this.updateSwatches();
  }

  load(pixels: string[]) {
    this.pixels = [...pixels];
    this.render();
  }

  private setColor(c: string) {
    this.color = c;
    if (this.tool === "eraser" || this.tool === "picker") {
      this.tool = "pen";
      this.canvas.parentElement!.querySelectorAll("[data-tool]").forEach((x) =>
        x.classList.toggle("on", (x as HTMLElement).dataset.tool === "pen"),
      );
    }
    this.updateSwatches();
  }

  private updateSwatches() {
    this.canvas.parentElement!.querySelectorAll<HTMLElement>(".px-swatch").forEach((s) =>
      s.classList.toggle("on", s.title === this.color),
    );
  }

  private apply(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * SIZE);
    const y = Math.floor(((e.clientY - r.top) / r.height) * SIZE);
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
    const i = y * SIZE + x;
    if (this.tool === "pen" || this.tool === "eraser") {
      const col = this.tool === "pen" ? this.color : "";
      const [lx, ly] = e.type === "pointermove" && this.last ? this.last : [x, y];
      const steps = Math.max(Math.abs(x - lx), Math.abs(y - ly), 1);
      for (let k = 0; k <= steps; k++) {
        const px = Math.round(lx + ((x - lx) * k) / steps);
        const py = Math.round(ly + ((y - ly) * k) / steps);
        this.pixels[py * SIZE + px] = col;
      }
      this.last = [x, y];
    }
    else if (this.tool === "fill") this.floodFill(x, y);
    else if (this.tool === "picker") {
      if (this.pixels[i]) this.setColor(this.pixels[i]);
      return;
    }
    this.render();
    if (this.tool === "fill") this.commit();
  }

  private floodFill(x0: number, y0: number) {
    const target = this.pixels[y0 * SIZE + x0];
    if (target === this.color) return;
    const stack = [[x0, y0]];
    while (stack.length) {
      const [x, y] = stack.pop()!;
      if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) continue;
      const i = y * SIZE + x;
      if (this.pixels[i] !== target) continue;
      this.pixels[i] = this.color;
      stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
  }

  private commit() {
    this.render();
    this.onChange([...this.pixels]);
  }

  private render() {
    const { ctx, cell } = this;
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const c = this.pixels[y * SIZE + x];
        // 透明のマスはチェック柄
        ctx.fillStyle = c || ((x + y) % 2 ? "#e9e9ef" : "#f7f7fa");
        ctx.fillRect(x * cell, y * cell, cell, cell);
      }
    }
    ctx.strokeStyle = "rgba(0,0,0,0.08)";
    for (let k = 0; k <= SIZE; k++) {
      ctx.beginPath(); ctx.moveTo(k * cell + 0.5, 0); ctx.lineTo(k * cell + 0.5, SIZE * cell); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, k * cell + 0.5); ctx.lineTo(SIZE * cell, k * cell + 0.5); ctx.stroke();
    }
  }
}

/** ドット絵をPNG画像にする（scale倍に拡大できる） */
export async function pixelsToPng(pixels: string[], scale = 1): Promise<Blob> {
  const c = document.createElement("canvas");
  c.width = c.height = SIZE * scale;
  const g = c.getContext("2d")!;
  pixels.forEach((col, i) => {
    if (!col) return;
    g.fillStyle = col;
    g.fillRect((i % SIZE) * scale, Math.floor(i / SIZE) * scale, scale, scale);
  });
  return new Promise((res) => c.toBlob((b) => res(b!), "image/png"));
}

/** 小さな見本画像（一覧のアイコン用） */
export function pixelsToDataUrl(pixels: string[], scale = 3): string {
  const c = document.createElement("canvas");
  c.width = c.height = SIZE * scale;
  const g = c.getContext("2d")!;
  pixels.forEach((col, i) => {
    if (!col) return;
    g.fillStyle = col;
    g.fillRect((i % SIZE) * scale, Math.floor(i / SIZE) * scale, scale, scale);
  });
  return c.toDataURL();
}
