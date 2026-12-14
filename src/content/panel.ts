/**
 * メタデータパネル
 * 画面下部に表示するメタデータパネルを担当
 */
import { CONFIG } from '../constants';
import { escapeHtml } from './utils';
import { extractSummary } from './parsePrompt';
import { setActiveImage } from './badge';

// 状態管理
let currentMetadata: any = null;
let currentImageUrl: string | null = null; // パネルに表示中の画像URL
let hideTimer: number | null = null;

// パネルの位置と高さ（端末ごとに chrome.storage.local へ保存）
interface PanelLayout {
  position: 'top' | 'bottom';
  height: number | null; // px。null は既定の高さ
}
const PANEL_LAYOUT_KEY = 'panelLayout';
let panelLayout: PanelLayout = { position: 'bottom', height: null };

/**
 * 保存されたパネルの位置と高さを読み込む
 */
function loadPanelLayout(): void {
  chrome.storage.local.get(PANEL_LAYOUT_KEY, (result) => {
    if (result[PANEL_LAYOUT_KEY]) {
      panelLayout = { ...panelLayout, ...result[PANEL_LAYOUT_KEY] };
    }
    // 読み込み前にパネルが作られていた場合も反映する
    const panel = document.querySelector('.d2-meta-panel') as HTMLElement | null;
    if (panel) {
      applyPanelLayout(panel);
    }
  });
}

/**
 * パネルの位置と高さを保存する
 */
function savePanelLayout(): void {
  chrome.storage.local.set({ [PANEL_LAYOUT_KEY]: panelLayout });
}

/**
 * パネルに位置と高さを反映する
 */
function applyPanelLayout(panel: HTMLElement): void {
  panel.setAttribute('data-position', panelLayout.position);
  panel.querySelector('.d2-meta-panel__nav-btn--position')?.setAttribute('data-position', panelLayout.position);
  if (panelLayout.height) {
    panel.style.height = `${panelLayout.height}px`;
  }
}

loadPanelLayout();

/**
 * テキストをクリップボードにコピーする
 */
export function copyTextToClipboard(text: string): void {
  navigator.clipboard.writeText(text)
    .then(() => {
      console.log('[PMV] テキストをクリップボードにコピーしました');
    })
    .catch(err => {
      console.error('[PMV] クリップボードへのコピーに失敗しました', err);
    });
}

/**
 * プロンプトテキストエリアからテキスト抽出
 */
export function getPromptText(): string {
  const promptTextArea = document.querySelector('.d2-meta-panel__prompt .d2-meta-panel__text');
  return promptTextArea ? (promptTextArea as HTMLElement).innerText || '' : '';
}

/**
 * オリジナルテキストエリアからテキスト抽出
 */
export function getOriginalText(): string {
  const originalTextArea = document.querySelector('.d2-meta-panel__original .d2-meta-panel__text');
  return originalTextArea ? (originalTextArea as HTMLElement).innerText || '' : '';
}

/**
 * メタデータパネルを作成
 */
function createPanel(): HTMLElement {
  // 既存のパネルがあれば削除
  const existingPanel = document.querySelector('.d2-meta-panel');
  if (existingPanel) {
    return existingPanel as HTMLElement;
  }
  
  // パネル要素を作成
  const panel = document.createElement('div');
  panel.className = 'd2-meta-panel';
  
  // リサイズハンドル：上
  const resizeHandleTop = document.createElement('div');
  resizeHandleTop.classList.add('d2-meta-panel__resize', 'd2-meta-panel__resize--top');
  resizeHandleTop.innerHTML = '⋯';
  resizeHandleTop.title = 'ドラッグしてリサイズ';
  panel.appendChild(resizeHandleTop);

  // ボタンエリア
  const navContainer = document.createElement('div');
  navContainer.className = 'd2-meta-panel__nav-container';
  panel.appendChild(navContainer);

  // 位置変更ボタン
  const positionButton = document.createElement('button');
  positionButton.classList.add('d2-meta-panel__nav-btn', 'd2-meta-panel__nav-btn--position');
  positionButton.title = '位置変更';
  positionButton.addEventListener('click', () => {
    // 上下を切り替えて保存
    panelLayout.position = panelLayout.position === 'top' ? 'bottom' : 'top';
    applyPanelLayout(panel);
    savePanelLayout();
  });
  navContainer.appendChild(positionButton);

  // 閉じるボタン
  const closeButton = document.createElement('button');
  closeButton.classList.add('d2-meta-panel__nav-btn', 'd2-meta-panel__nav-btn--close');
  closeButton.textContent = '×';
  closeButton.title = '閉じる';
  closeButton.addEventListener('click', () => {
    hidePanel();
  });
  navContainer.appendChild(closeButton);


  // コンテンツ部分
  const content = document.createElement('div');
  content.className = 'd2-meta-panel__layout';
  panel.appendChild(content);
  
  // プロンプト部分
  const promptSection = document.createElement('div');
  promptSection.className = 'd2-meta-panel__prompt';
  promptSection.style.backgroundColor = '#444';
  content.appendChild(promptSection);

  // プロンプトコピーボタン
  const promptCopyButton = document.createElement('button');
  promptCopyButton.classList.add('d2-meta-panel__copy-btn');
  promptCopyButton.textContent = 'COPY';
  promptCopyButton.title = 'プロンプトをコピー';
  promptCopyButton.addEventListener('click', () => {
    const text = getPromptText();
    copyTextToClipboard(text);
  });
  promptSection.appendChild(promptCopyButton);

  // プロンプトテキスト枠
  const promptTextArea = document.createElement('div');
  promptTextArea.className = 'd2-meta-panel__text';
  promptSection.appendChild(promptTextArea);

  // オリジナル部分
  const originalSection = document.createElement('div');
  originalSection.className = 'd2-meta-panel__original';
  originalSection.style.backgroundColor = '#444';
  content.appendChild(originalSection);

  // オリジナルコピーボタン
  const originalCopyButton = document.createElement('button');
  originalCopyButton.classList.add('d2-meta-panel__copy-btn');
  originalCopyButton.textContent = 'COPY';
  originalCopyButton.title = 'オリジナルメタデータをコピー';
  originalCopyButton.addEventListener('click', () => {
    const text = getOriginalText();
    copyTextToClipboard(text);
  });
  originalSection.appendChild(originalCopyButton);

  // オリジナルテキスト枠
  const originalTextArea = document.createElement('div');
  originalTextArea.className = 'd2-meta-panel__text';
  originalSection.appendChild(originalTextArea);

  // リサイズハンドル：下
  const resizeHandleBottom = document.createElement('div');
  resizeHandleBottom.classList.add('d2-meta-panel__resize', 'd2-meta-panel__resize--bottom');
  resizeHandleBottom.innerHTML = '⋯';
  resizeHandleBottom.title = 'ドラッグしてリサイズ';
  panel.appendChild(resizeHandleBottom);

  // リサイズ機能
  let startY = 0;
  let startHeight = 0;
  
  // 上のリサイズハンドル
  resizeHandleTop.addEventListener('mousedown', (e) => {
    e.preventDefault();
    startY = e.clientY;
    startHeight = parseInt(getComputedStyle(panel).height, 10);
    document.addEventListener('mousemove', resizePanelTop);
    document.addEventListener('mouseup', stopResize);
  });

  // 下のリサイズハンドル
  resizeHandleBottom.addEventListener('mousedown', (e) => {
    e.preventDefault();
    startY = e.clientY;
    startHeight = parseInt(getComputedStyle(panel).height, 10);
    document.addEventListener('mousemove', resizePanelBottom);
    document.addEventListener('mouseup', stopResize);
  });
  
  function resizePanelTop(e: MouseEvent) {
    const newHeight = startHeight - (e.clientY - startY);
    if (newHeight > 100) {
      panel.style.height = `${newHeight}px`;
    }
  }

  function resizePanelBottom(e: MouseEvent) {
    const newHeight = startHeight + (e.clientY - startY);
    if (newHeight > 100) {
      panel.style.height = `${newHeight}px`;
    }
  }

  function stopResize() {
    document.removeEventListener('mousemove', resizePanelTop);
    document.removeEventListener('mousemove', resizePanelBottom);
    document.removeEventListener('mouseup', stopResize);

    // リサイズ後の高さを保存
    panelLayout.height = parseInt(getComputedStyle(panel).height, 10);
    savePanelLayout();
  }

  // 保存された位置と高さを反映
  applyPanelLayout(panel);

  document.body.appendChild(panel);
  return panel;
}

/**
 * パネルのコンテンツを描画
 */
function renderPanelContent(panel: HTMLElement, metadata: any): void {
  const promptTextArea = panel.querySelector('.d2-meta-panel__prompt .d2-meta-panel__text');
  const originalTextArea = panel.querySelector('.d2-meta-panel__original .d2-meta-panel__text');
  
  if (!promptTextArea || !originalTextArea) return;
  
  // メタデータが見つかるかどうかを判定
  const hasMetadata = metadata.parsed && metadata.parsed.items && metadata.parsed.items.length > 0;
  
  // パネルの透明度を設定
  panel.style.opacity = hasMetadata ? '1' : '0.5';
  
  // PNG以外の形式の場合
  if (metadata.isNotPng) {
    promptTextArea.innerHTML = '<p>PNG以外の画像形式のため、メタデータは表示されません。</p>';
    originalTextArea.innerHTML = '';
    return;
  }
  
  // プロンプト情報を抽出
  const summary = metadata.parsed && metadata.parsed.items ? 
    extractSummary(metadata.parsed.items) : {};

  // プロンプト情報
  let promptHtml = '';
  
  if (summary.prompt) {
    promptHtml += `<h3>Prompt</h3><p style="white-space: pre-wrap;">${escapeHtml(summary.prompt)}</p>`;
  }
  
  if (summary.negative) {
    promptHtml += `<h3>Negative Prompt</h3><p style="white-space: pre-wrap;">${escapeHtml(summary.negative)}</p>`;
  }
  
  // パラメータ情報
  let paramsHtml = '<h3>Parameters</h3><ul>';
  if (summary.sampler) paramsHtml += `<li>Sampler: ${escapeHtml(summary.sampler)}</li>`;
  if (summary.steps) paramsHtml += `<li>Steps: ${escapeHtml(summary.steps)}</li>`;
  if (summary.cfg) paramsHtml += `<li>CFG: ${escapeHtml(summary.cfg)}</li>`;
  if (summary.seed) paramsHtml += `<li>Seed: ${escapeHtml(summary.seed)}</li>`;
  if (summary.model) paramsHtml += `<li>Model: ${escapeHtml(summary.model)}</li>`;
  if (summary.size) paramsHtml += `<li>Size: ${escapeHtml(summary.size)}</li>`;
  if (summary.software) paramsHtml += `<li>Software: ${escapeHtml(summary.software)}</li>`;
  paramsHtml += '</ul>';
  
  promptTextArea.innerHTML = promptHtml || '<p>プロンプト情報が見つかりませんでした。</p>';
  originalTextArea.innerHTML = paramsHtml;
  
  // オリジナルデータ
  if (metadata.parsed && metadata.parsed.items && metadata.parsed.items.length > 0) {
    let originalHtml = '<h3>Original Data</h3><ul>';
    metadata.parsed.items.forEach((item: any) => {
      originalHtml += `<li><strong>${escapeHtml(item.keyword)}</strong>: <span style="white-space: pre-wrap;">${escapeHtml(item.text)}</span></li>`;
    });
    originalHtml += '</ul>';
    originalTextArea.innerHTML += originalHtml;
  }
}

/**
 * パネルを表示
 * imageUrl はどの画像のメタデータかを示す（ボタンの強調表示と開閉判定に使う）
 */
export function showPanel(metadata: any, imageUrl: string | null = null): void {
  
  // パネルを作成または取得
  const panel = createPanel();
  
  // 非表示タイマーをクリア
  if (hideTimer) {
    clearTimeout(hideTimer);
    hideTimer = null;
  }
  
  // メタデータを表示
  renderPanelContent(panel, metadata);
  
  // パネルを表示
  panel.setAttribute('data-is-show', 'true');
  
  // 状態更新
  currentMetadata = metadata;
  currentImageUrl = imageUrl;
  setActiveImage(imageUrl);
}

/**
 * パネルを非表示
 */
export function hidePanel(): void {
  // 表示中の画像をすぐに解除する（直後のボタン操作で正しく判定するため）
  currentImageUrl = null;
  setActiveImage(null);

  // 非表示タイマーをセット
  if (hideTimer) clearTimeout(hideTimer);
  
  hideTimer = window.setTimeout(() => {
    const panel = document.querySelector('.d2-meta-panel');
    if (panel) {
      panel.setAttribute('data-is-show', 'false');
    }
    hideTimer = null;
  }, CONFIG.HIDE_DELAY);
}

/**
 * 現在のメタデータを取得
 */
export function getCurrentMetadata(): any {
  return currentMetadata;
}

/**
 * パネルに表示中の画像URLを取得（非表示なら null）
 */
export function getCurrentImageUrl(): string | null {
  return currentImageUrl;
}

/**
 * パネルが表示中かどうか
 */
export function isPanelShown(): boolean {
  return document.querySelector('.d2-meta-panel[data-is-show="true"]') !== null && hideTimer === null;
}
