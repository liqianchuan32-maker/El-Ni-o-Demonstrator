// T5 独立预览页：名字 / 日期 / 勾选发现 → 画布预览 + 下载 1200×800 PNG。
// 只演示组件，不碰 main.ts；组件契约见 src/components/Certificate.ts。
import { CONTENT } from "../src/data/content.ts";
import { drawCertificate, exportCertificatePNG } from "../src/components/Certificate.ts";

const nameInput = document.getElementById("name") as HTMLInputElement;
const dateInput = document.getElementById("date") as HTMLInputElement;
const checksEl = document.getElementById("checks") as HTMLDivElement;
const statusEl = document.getElementById("status") as HTMLSpanElement;
const downloadBtn = document.getElementById("download") as HTMLButtonElement;
const renderBtn = document.getElementById("render") as HTMLButtonElement;
const canvas = document.getElementById("cert") as HTMLCanvasElement;

function today(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}
dateInput.value = today();

// 4 个发现做成可勾选：默认全选，取消勾选可验证"未集齐"时的证书表现。
const picked = new Set(CONTENT.discoveries.map((d) => d.id));
for (const item of CONTENT.discoveries) {
  const label = document.createElement("label");
  const box = document.createElement("input");
  box.type = "checkbox";
  box.checked = true;
  box.dataset.id = item.id;
  box.addEventListener("change", () => {
    if (box.checked) picked.add(item.id);
    else picked.delete(item.id);
    render();
  });
  label.append(box, document.createTextNode(item.title));
  checksEl.appendChild(label);
}

function currentOptions() {
  return {
    name: nameInput.value.trim() || "探索者",
    date: dateInput.value || today(),
    discoveries: CONTENT.discoveries.filter((d) => picked.has(d.id)),
  };
}

function render(): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    statusEl.textContent = "浏览器不支持 2D canvas";
    return;
  }
  drawCertificate(ctx, currentOptions());
  statusEl.textContent = `画布预览 · 已选 ${picked.size} / 4 项发现`;
}

nameInput.addEventListener("input", render);
dateInput.addEventListener("change", render);
renderBtn.addEventListener("click", render);

downloadBtn.addEventListener("click", async () => {
  downloadBtn.disabled = true;
  statusEl.textContent = "正在生成 PNG…";
  try {
    const blob = await exportCertificatePNG(currentOptions());
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeName = (nameInput.value.trim() || "探索者").replace(/[\\/:*?"<>|]/g, "_");
    a.href = url;
    a.download = `厄尔尼诺探索证书-${safeName}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    statusEl.textContent = `已生成 PNG · ${(blob.size / 1024).toFixed(1)} KB · 1200×800`;
  } catch (error) {
    statusEl.textContent = `导出失败：${error instanceof Error ? error.message : String(error)}`;
  } finally {
    downloadBtn.disabled = false;
  }
});

render();
