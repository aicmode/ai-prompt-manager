"use strict";

// ---- Storage and seed data -------------------------------------------------
const STORAGE_KEY = "aiPromptManager.prompts.v1";
const SORT_KEY = "aiPromptManager.sortMode.v1";
const AI_COLORS = { ChatGPT: "#56d6a0", Claude: "#e58a62", Gemini: "#6e9bff", Codex: "#a77aff", その他: "#a2a8bb" };
const SAMPLE_PROMPTS = [
  { title: "読みやすいブログ記事の構成案", category: "ブログ", ai: "ChatGPT", content: "あなたは経験豊富なWeb編集者です。以下のテーマについて、読者の検索意図を満たすブログ記事の構成案を作成してください。\n\nテーマ：［ここにテーマ］\n対象読者：［ここに対象読者］\n\nH2・H3の見出しと、各見出しで伝える要点を箇条書きで示してください。", tags: ["ブログ", "SEO", "構成"], favorite: true },
  { title: "コードレビューと改善提案", category: "開発", ai: "Codex", content: "次のコードをレビューしてください。バグ、セキュリティ、可読性、パフォーマンスの観点から問題点を指摘し、理由と改善後のコードを提示してください。既存の仕様は維持してください。\n\n［コードを貼り付け］", tags: ["開発", "レビュー"], favorite: true },
  { title: "SNS投稿を1週間分作成", category: "SNS", ai: "Claude", content: "以下の商品・サービスについて、SNS投稿を7日分作成してください。各投稿は親しみやすい文章にし、冒頭のフック、本文、CTA、ハッシュタグを含めてください。\n\n商品：［商品名］\nターゲット：［対象ユーザー］", tags: ["SNS", "投稿", "企画"], favorite: false },
  { title: "ショート動画の台本ジェネレーター", category: "動画編集", ai: "Gemini", content: "60秒以内の縦型ショート動画の台本を作成してください。最初の3秒で興味を引き、テンポよく展開し、最後に行動を促してください。画面テロップと映像の指示も併記してください。\n\nテーマ：［テーマ］", tags: ["動画", "台本", "ショート"], favorite: false },
  { title: "顧客ペルソナの設計", category: "マーケティング", ai: "ChatGPT", content: "以下のサービスの主要な顧客ペルソナを3名設計してください。属性、課題、目標、購買の決め手、情報収集チャネルを具体的にまとめてください。\n\nサービス：［サービス概要］", tags: ["マーケティング", "ペルソナ"], favorite: false }
];

const $ = (selector, root = document) => root.querySelector(selector);
const elements = {
  grid: $("#promptGrid"), empty: $("#emptyState"), search: $("#searchInput"),
  categoryFilter: $("#categoryFilter"), aiFilter: $("#aiFilter"), favoriteFilter: $("#favoriteFilter"), sortSelect: $("#sortSelect"),
  formDialog: $("#formDialog"), detailDialog: $("#detailDialog"), confirmDialog: $("#confirmDialog"),
  form: $("#promptForm"), toastContainer: $("#toastContainer")
};

let prompts = loadPrompts();
let activePromptId = null;

function loadPrompts() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored !== null) return normalizePrompts(JSON.parse(stored));
  } catch (error) {
    console.warn("保存データを読み込めなかったため、サンプルデータを表示します。", error);
  }
  const seeded = normalizePrompts(SAMPLE_PROMPTS.map((prompt, index) => ({ ...prompt, id: createId(), createdAt: new Date(Date.now() - index * 60000).toISOString(), updatedAt: new Date().toISOString() })));
  localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
  return seeded;
}

function normalizePrompts(data) {
  if (!Array.isArray(data)) throw new Error("JSONの形式が正しくありません");
  return data.map((item) => {
    if (!item || !item.title || !item.content) throw new Error("必須項目がないデータです");
    const content = String(item.content);
    const copyCount = Number(item.copyCount);
    const lastUsedAt = typeof item.lastUsedAt === "string" && !Number.isNaN(Date.parse(item.lastUsedAt)) ? item.lastUsedAt : null;
    return {
      id: String(item.id || createId()), title: String(item.title), category: String(item.category || "その他"),
      ai: String(item.ai || "その他"), content,
      tags: Array.isArray(item.tags) ? item.tags.map(String) : [], favorite: Boolean(item.favorite),
      copyCount: Number.isFinite(copyCount) && copyCount > 0 ? Math.floor(copyCount) : 0,
      lastUsedAt, characterCount: countChars(content),
      createdAt: item.createdAt || new Date().toISOString(), updatedAt: item.updatedAt || new Date().toISOString()
    };
  });
}

function countChars(text) {
  return Array.from(String(text ?? "")).length;
}

function formatDateTime(isoString) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "未使用";
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function createId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function savePrompts() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(prompts));
}

function saveSortMode() {
  localStorage.setItem(SORT_KEY, elements.sortSelect.value);
}

function restoreSortMode() {
  const saved = localStorage.getItem(SORT_KEY);
  if (saved && [...elements.sortSelect.options].some((option) => option.value === saved)) elements.sortSelect.value = saved;
}

// ---- Rendering and filtering ----------------------------------------------
function render() {
  const query = elements.search.value.trim().toLocaleLowerCase("ja");
  const category = elements.categoryFilter.value;
  const ai = elements.aiFilter.value;
  const favoritesOnly = elements.favoriteFilter.getAttribute("aria-pressed") === "true";
  const filtered = prompts.filter((prompt) => {
    const searchable = [prompt.title, prompt.content, ...prompt.tags].join(" ").toLocaleLowerCase("ja");
    return (!query || searchable.includes(query)) && (category === "all" || prompt.category === category) && (ai === "all" || prompt.ai === ai) && (!favoritesOnly || prompt.favorite);
  });

  elements.grid.replaceChildren(...sortPrompts(filtered).map(createPromptCard));
  elements.empty.hidden = filtered.length > 0;
  elements.grid.hidden = filtered.length === 0;
  $("#resultCount").textContent = `${filtered.length} 件`;
  $("#totalCount").textContent = prompts.length;
  $("#favoriteCount").textContent = prompts.filter((prompt) => prompt.favorite).length;
}

function sortPrompts(list) {
  const time = (value) => (value ? Date.parse(value) || 0 : 0);
  const byRecentUse = (a, b) => time(b.lastUsedAt) - time(a.lastUsedAt) || time(b.createdAt) - time(a.createdAt);
  const comparators = {
    added: (a, b) => time(b.createdAt) - time(a.createdAt),
    title: (a, b) => a.title.localeCompare(b.title, "ja"),
    copyCount: (a, b) => b.copyCount - a.copyCount || byRecentUse(a, b),
    lastUsed: byRecentUse,
    charCount: (a, b) => b.characterCount - a.characterCount || time(b.createdAt) - time(a.createdAt)
  };
  const compare = comparators[elements.sortSelect.value] || comparators.added;
  return [...list].sort((a, b) => {
    if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
    return a.favorite ? byRecentUse(a, b) : compare(a, b);
  });
}

function createPromptCard(prompt, index) {
  const card = document.createElement("article");
  card.className = `prompt-card${prompt.favorite ? " is-favorite" : ""}`;
  card.tabIndex = 0;
  card.setAttribute("role", "button");
  card.setAttribute("aria-label", `${prompt.title}の詳細を開く`);
  card.style.setProperty("--card-color", AI_COLORS[prompt.ai] || AI_COLORS.その他);
  card.style.animationDelay = `${Math.min(index * 45, 250)}ms`;
  card.innerHTML = `
    <div class="card-top"><span class="ai-badge"><i class="ai-dot"></i>${escapeHtml(prompt.ai)}</span><div class="card-actions"><button class="card-copy-button" type="button" aria-label="プロンプトをコピー" title="コピー">⧉</button><button class="favorite-button ${prompt.favorite ? "active" : ""}" type="button" aria-label="${prompt.favorite ? "お気に入りから外す" : "お気に入りに追加"}" aria-pressed="${prompt.favorite}">${prompt.favorite ? "★" : "☆"}</button></div></div>
    <h3>${escapeHtml(prompt.title)}</h3><p class="card-preview">${escapeHtml(prompt.content)}</p>
    <div class="card-meta"><span>${prompt.characterCount}文字</span><span>コピー ${prompt.copyCount}回</span><span>最終使用：${prompt.lastUsedAt ? formatDateTime(prompt.lastUsedAt) : "未使用"}</span></div>
    <div class="card-bottom"><div class="tags">${prompt.tags.slice(0, 2).map((tag) => `<span class="tag">#${escapeHtml(tag)}</span>`).join("")}</div><span class="category-label">${escapeHtml(prompt.category)}</span></div>`;
  const open = () => openDetail(prompt.id);
  card.addEventListener("click", open);
  card.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); open(); } });
  $(".favorite-button", card).addEventListener("click", (event) => { event.stopPropagation(); toggleFavorite(prompt.id); });
  $(".card-copy-button", card).addEventListener("click", (event) => { event.stopPropagation(); copyPrompt(prompt.id); });
  return card;
}

function escapeHtml(value) {
  const node = document.createElement("div");
  node.textContent = String(value);
  return node.innerHTML;
}

function toggleFavorite(id) {
  const prompt = prompts.find((item) => item.id === id);
  if (!prompt) return;
  prompt.favorite = !prompt.favorite;
  prompt.updatedAt = new Date().toISOString();
  savePrompts(); render();
  if (elements.detailDialog.open && activePromptId === id) renderDetail(prompt);
  showToast(prompt.favorite ? "お気に入りに追加しました" : "お気に入りから外しました");
}

async function copyPrompt(id) {
  const prompt = prompts.find((item) => item.id === id);
  if (!prompt) return;
  try {
    await copyToClipboard(prompt.content);
    prompt.copyCount += 1;
    prompt.lastUsedAt = new Date().toISOString();
    savePrompts(); render();
    if (elements.detailDialog.open && activePromptId === id) renderDetail(prompt);
    showToast("クリップボードにコピーしました");
  } catch {
    showToast("コピーできませんでした。ブラウザの権限をご確認ください");
  }
}

async function copyToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.append(textarea);
  textarea.select();
  const succeeded = document.execCommand("copy");
  textarea.remove();
  if (!succeeded) throw new Error("copy failed");
}

// ---- Form and detail dialogs ----------------------------------------------
function openForm(prompt = null) {
  elements.form.reset();
  $("#promptId").value = prompt?.id || "";
  $("#formTitle").textContent = prompt ? "プロンプトを編集" : "新しいプロンプト";
  if (prompt) {
    $("#titleInput").value = prompt.title; $("#categoryInput").value = prompt.category;
    $("#aiInput").value = prompt.ai; $("#contentInput").value = prompt.content;
    $("#tagsInput").value = prompt.tags.join(", ");
    $("#favoriteInput").checked = prompt.favorite;
  }
  updateEditorCharCount();
  elements.formDialog.showModal();
  requestAnimationFrame(() => $("#titleInput").focus());
}

function updateEditorCharCount() {
  $("#editorCharCount").textContent = `${countChars($("#contentInput").value)}文字`;
}

function openDetail(id) {
  const prompt = prompts.find((item) => item.id === id);
  if (!prompt) return;
  activePromptId = id;
  renderDetail(prompt);
  elements.detailDialog.showModal();
}

function renderDetail(prompt) {
  $("#detailMeta").innerHTML = `<span>${escapeHtml(prompt.ai)}</span><span>${escapeHtml(prompt.category)}</span>`;
  $("#detailTitle").textContent = prompt.title;
  $("#detailTags").innerHTML = prompt.tags.map((tag) => `<span class="tag">#${escapeHtml(tag)}</span>`).join("");
  $("#detailStats").innerHTML = `
    <div><span>文字数</span><strong>${prompt.characterCount}文字</strong></div>
    <div><span>コピー回数</span><strong>${prompt.copyCount}回</strong></div>
    <div><span>最終使用</span><strong>${prompt.lastUsedAt ? formatDateTime(prompt.lastUsedAt) : "未使用"}</strong></div>
    <div><span>お気に入り</span><strong>${prompt.favorite ? "★ 登録中" : "未登録"}</strong></div>`;
  $("#detailContent").textContent = prompt.content;
  const favoriteButton = $("#detailFavoriteButton");
  favoriteButton.textContent = prompt.favorite ? "★" : "☆";
  favoriteButton.setAttribute("aria-pressed", String(prompt.favorite));
  favoriteButton.classList.toggle("active", prompt.favorite);
}

elements.form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!elements.form.reportValidity()) return;
  const id = $("#promptId").value;
  const content = $("#contentInput").value.trim();
  const data = {
    title: $("#titleInput").value.trim(), category: $("#categoryInput").value, ai: $("#aiInput").value,
    content, characterCount: countChars(content), favorite: $("#favoriteInput").checked,
    tags: [...new Set($("#tagsInput").value.split(/[,、]/).map((tag) => tag.trim().replace(/^#/, "")).filter(Boolean))],
    updatedAt: new Date().toISOString()
  };
  if (id) {
    const index = prompts.findIndex((item) => item.id === id);
    if (index !== -1) prompts[index] = { ...prompts[index], ...data };
  } else {
    prompts.unshift({ ...data, id: createId(), copyCount: 0, lastUsedAt: null, createdAt: new Date().toISOString() });
  }
  savePrompts(); render(); elements.formDialog.close(); showToast(id ? "プロンプトを更新しました" : "プロンプトを保存しました");
});

// ---- Import, export and utility actions ------------------------------------
function showToast(message) {
  const toast = document.createElement("div");
  toast.className = "toast"; toast.textContent = `✓  ${message}`;
  elements.toastContainer.append(toast);
  setTimeout(() => { toast.classList.add("leaving"); setTimeout(() => toast.remove(), 260); }, 2600);
}

function closeOnBackdrop(dialog, event) {
  if (event.target === dialog) dialog.close();
}

document.querySelectorAll(".close-dialog").forEach((button) => button.addEventListener("click", () => elements.formDialog.close()));
document.querySelectorAll(".close-detail").forEach((button) => button.addEventListener("click", () => elements.detailDialog.close()));
elements.formDialog.addEventListener("click", (event) => closeOnBackdrop(elements.formDialog, event));
elements.detailDialog.addEventListener("click", (event) => closeOnBackdrop(elements.detailDialog, event));
$("#openFormButton").addEventListener("click", () => openForm());
$("#emptyAddButton").addEventListener("click", () => openForm());
$("#editButton").addEventListener("click", () => { const prompt = prompts.find((item) => item.id === activePromptId); elements.detailDialog.close(); openForm(prompt); });
$("#copyButton").addEventListener("click", () => copyPrompt(activePromptId));
$("#detailFavoriteButton").addEventListener("click", () => toggleFavorite(activePromptId));
$("#contentInput").addEventListener("input", updateEditorCharCount);
$("#deleteButton").addEventListener("click", () => elements.confirmDialog.showModal());
$("#cancelDelete").addEventListener("click", () => elements.confirmDialog.close());
$("#confirmDelete").addEventListener("click", () => {
  prompts = prompts.filter((item) => item.id !== activePromptId); savePrompts(); render();
  elements.confirmDialog.close(); elements.detailDialog.close(); showToast("プロンプトを削除しました");
});

elements.search.addEventListener("input", render);
elements.categoryFilter.addEventListener("change", render);
elements.aiFilter.addEventListener("change", render);
elements.sortSelect.addEventListener("change", () => { saveSortMode(); render(); });
elements.favoriteFilter.addEventListener("click", () => {
  const pressed = elements.favoriteFilter.getAttribute("aria-pressed") === "true";
  elements.favoriteFilter.setAttribute("aria-pressed", String(!pressed)); render();
});
$("#clearFiltersButton").addEventListener("click", () => {
  elements.search.value = ""; elements.categoryFilter.value = "all"; elements.aiFilter.value = "all";
  elements.sortSelect.value = "added"; saveSortMode(); elements.favoriteFilter.setAttribute("aria-pressed", "false"); render();
});
document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); elements.search.focus(); }
});

$("#exportButton").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(prompts, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob); const link = document.createElement("a");
  link.href = url; link.download = `ai-prompts-${new Date().toISOString().slice(0, 10)}.json`; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000); showToast("JSONをエクスポートしました");
});
$("#importButton").addEventListener("click", () => $("#importFile").click());
$("#importFile").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const imported = normalizePrompts(JSON.parse(await file.text()));
    prompts = imported; savePrompts(); render(); showToast(`${imported.length}件をインポートしました`);
  } catch (error) { showToast(`インポート失敗：${error.message}`); }
  event.target.value = "";
});

restoreSortMode();
render();
