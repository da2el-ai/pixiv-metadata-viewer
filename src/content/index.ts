/**
 * コンテンツスクリプト
 * pixivのページ上で実行され、画像の検出とUI表示を担当
 */
import { CONFIG } from '../constants';
import { createBadge, removeBadge } from './badge';
import { showPanel, hidePanel, getPromptText, copyTextToClipboard, getCurrentImageUrl, isPanelShown } from './panel';
import { loadSettings, getCurrentSettings, saveSettings, Settings } from './settings';
import {
  CheckedImage,
  hasValidMetadata,
  createErrorMetadataFrom,
  fetchMetadata,
  getOriginalBaseUrl,
  prepareOriginalImageUrls,
  checkedImages
} from './metaData';

// 状態管理
let hoverTimer: number | null = null;
let isDisplayDisabled = false; // 設定でメタデータ表示機能が無効にされているかどうか

// 取得中の画像（同じ画像を同時に取得しないため）
const pendingChecks: Map<string, Promise<CheckedImage>> = new Map();

console.log("/////////////////// PIXIV-METADATA-VIEWER");

/**
 * 画像URLがターゲットパターンにマッチするか確認
 */
function isTargetImage(url: string): boolean {
  return CONFIG.IMAGE_URL_PATTERNS.some(pattern => pattern.test(url));
}

/**
 * 画像のメタデータを取得してチェック済みリストに登録
 * チェック済みならキャッシュを返す
 */
async function getCheckedImage(imgUrl: string): Promise<CheckedImage> {
  const cached = checkedImages.get(imgUrl);
  if (cached) {
    return cached;
  }

  // 取得中なら同じ結果を待つ
  const pending = pendingChecks.get(imgUrl);
  if (pending) {
    return pending;
  }

  const task = (async (): Promise<CheckedImage> => {
    const originalBaseUrl = getOriginalBaseUrl(imgUrl);
    const originalImages = prepareOriginalImageUrls(originalBaseUrl);

    let checked: CheckedImage;
    try {
      const metadata = await fetchMetadata(originalImages);
      checked = {
        url: imgUrl,
        hasMetadata: hasValidMetadata(metadata),
        baseUrl: originalBaseUrl,
        metadata
      };
    } catch (error) {
      // エラーの場合もチェック済みリストに追加（メタデータなしとして）
      checked = {
        url: imgUrl,
        hasMetadata: false,
        baseUrl: originalBaseUrl,
        metadata: createErrorMetadataFrom(error)
      };
    }

    checkedImages.set(imgUrl, checked);
    return checked;
  })();

  pendingChecks.set(imgUrl, task);
  try {
    return await task;
  } finally {
    pendingChecks.delete(imgUrl);
  }
}

/**
 * 画像をチェックし、メタデータがあればボタンを付ける
 * マウスホバー時と全画像チェック時の両方で使う
 */
async function checkImage(imgElement: HTMLImageElement): Promise<void> {
  // メタデータ表示機能が無効の場合は処理をスキップ
  if (isDisplayDisabled) {
    return;
  }

  const imgUrl = imgElement.src;
  const checked = await getCheckedImage(imgUrl);

  // 取得中に別の画像に差し替わっていたら何もしない
  if (imgElement.src !== imgUrl) {
    return;
  }

  if (checked.hasMetadata) {
    createBadge(imgElement, imgUrl, onMetaButtonClick);
  } else {
    // 使い回された枠に前の作品のボタンが残っていれば外す
    removeBadge(imgElement);
  }
}

/**
 * METAボタンのクリック処理
 * - パネル非表示、または別の画像を表示中 → その画像のメタデータを表示
 * - 同じ画像を表示中 → パネルを閉じる
 */
async function onMetaButtonClick(imgUrl: string): Promise<void> {
  if (isPanelShown() && getCurrentImageUrl() === imgUrl) {
    hidePanel();
    return;
  }

  const checked = await getCheckedImage(imgUrl);
  showPanel(checked.metadata, imgUrl);
}

/**
 * ページ内の画像をチェックしてバッジを付ける
 */
function checkImagesAndAddBadges(): void {
  const topSideMenuImages = document.querySelectorAll('.__top_side_menu_body img, .ranking-items img');

  topSideMenuImages.forEach(imgElement => {
    const imgUrl = (imgElement as HTMLImageElement).src;
    if (isTargetImage(imgUrl)) {
      checkImage(imgElement as HTMLImageElement);
    }
  });
}

// DOM変更を監視するためのタイマーID
let mutationDebounceTimer: number | null = null;

// MutationObserverのインスタンス
let observer: MutationObserver | null = null;

// 手動チェックボタンの要素
let checkButton: HTMLElement | null = null;

/**
 * 設定を適用する
 */
function applySettings(settings: Settings): void {
  // メタデータ表示機能の設定を適用
  if (settings.enableMetadataDisplay) {
    // メタデータ表示を有効化
    isDisplayDisabled = false;
  } else {
    // メタデータ表示を無効化（パネルを閉じ、METAボタンを隠す）
    isDisplayDisabled = true;
    hidePanel();
  }
  document.documentElement.classList.toggle('d2-meta-disabled', isDisplayDisabled);
  
  // 全画像一括チェックの設定を適用
  // 'auto': 自動でチェック（デフォルト）
  // 'disabled': 自動チェックを無効
  // 'manual': 手動ボタンを表示
  if (settings.bulkCheckMode === 'disabled') {
    // 自動チェックを無効化
    disableMutationObserver();
    hideCheckButton();
  } else if (settings.bulkCheckMode === 'manual') {
    // 手動ボタンを表示
    disableMutationObserver();
    showCheckButton();
  } else {
    // 自動でチェック（デフォルト）
    setupMutationObserver();
    hideCheckButton();
  }
}

/**
 * DOM変更を監視するMutationObserverの設定
 */
function setupMutationObserver(): void {
  // 既存のObserverがあれば切断
  if (observer) {
    observer.disconnect();
    observer = null;
  }
  
  // MutationObserverのコールバック
  const mutationCallback = (mutations: MutationRecord[]) => {
    // 変更があった場合、遅延処理を行う
    if (mutationDebounceTimer) {
      clearTimeout(mutationDebounceTimer);
    }
    
    // 1000msの遅延を入れて画像チェックを実行
    mutationDebounceTimer = window.setTimeout(() => {
      // console.log("[PMV] DOM変更を検知、画像チェックを実行します");
      checkImagesAndAddBadges();
    }, 1000);
  };
  
  // MutationObserverの設定
  observer = new MutationObserver(mutationCallback);
  
  // 監視オプション
  const config = {
    childList: true,  // 子ノードの変更を監視
    subtree: true,    // 子孫ノードの変更も監視
  };
  
  // bodyの変更を監視開始
  observer.observe(document.body, config);
  
  // console.log("[PMV] MutationObserver設定完了");
}

/**
 * MutationObserverを無効化
 */
function disableMutationObserver(): void {
  if (observer) {
    observer.disconnect();
    observer = null;
    // console.log("[PMV] MutationObserver無効化");
  }
}

/**
 * 手動チェックボタンを作成
 */
function createCheckButton(): HTMLElement {
  // 既存のボタンがあれば削除
  if (checkButton) {
    checkButton.remove();
    checkButton = null;
  }
  
  // ボタン要素を作成
  const button = document.createElement('div');
  button.className = 'd2-meta-checkbtn';
  button.title = '全画像をチェック';

  const iconUrl = chrome.runtime.getURL('img/icon.svg');
  button.style.backgroundImage = `url("${iconUrl}")`;
  
  // クリックイベントを設定
  button.addEventListener('click', () => {
    checkImagesAndAddBadges();
  });
  
  // bodyに追加
  document.body.appendChild(button);
  
  return button;
}

/**
 * 手動チェックボタンを表示
 */
function showCheckButton(): void {
  if (!checkButton) {
    checkButton = createCheckButton();
  }
  checkButton.style.display = 'block';
}

/**
 * 手動チェックボタンを非表示
 */
function hideCheckButton(): void {
  if (checkButton) {
    checkButton.style.display = 'none';
  }
}

/**
 * 初期化
 */
async function initialize(): Promise<void> {
  // console.log("[PMV] initialize");

  // 設定を読み込む
  await loadSettings();
  
  // 設定変更イベントのリスナーを設定
  document.addEventListener('d2-settings-changed', (e: Event) => {
    const settings = (e as CustomEvent<Settings>).detail;
    applySettings(settings);
  });

  // 現在の設定を適用
  applySettings(getCurrentSettings());

  // 設定に応じた初期化処理
  setTimeout(() => {
    const settings = getCurrentSettings();
    
    // 全画像一括チェックの設定に応じた処理
    if (settings.bulkCheckMode === 'disabled') {
      // 自動チェックを無効化
      // console.log("[PMV] 自動チェック無効モード");
    } else if (settings.bulkCheckMode === 'manual') {
      // 手動ボタンを表示
      // console.log("[PMV] 手動チェックモード");
    } else {
      // 自動でチェック（デフォルト）
      // console.log("[PMV] 自動チェックモード");
      checkImagesAndAddBadges();
      // 初回チェック後にMutationObserverを設定
      setupMutationObserver();
    }
  }, 1000);

  // 画像ホバー検出（パネルは開かず、メタデータの有無を調べてボタンを付けるだけ）
  document.addEventListener('mouseover', (e) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'IMG') {
      const imgElement = target as HTMLImageElement;

      // URLパターンチェック
      if (isTargetImage(imgElement.src)) {
        // 前のタイマーをクリア
        if (hoverTimer) clearTimeout(hoverTimer);

        // 新しいタイマーをセット
        hoverTimer = window.setTimeout(() => {
          checkImage(imgElement);
        }, CONFIG.HOVER_DELAY);
      }
    }
  });

  // キーボード操作
  document.addEventListener('keydown', (e: KeyboardEvent) => {
    // パネルが表示されているときだけ処理する
    if (!isPanelShown()) {
      return;
    }

    // Escでパネルを閉じる
    if (e.key === 'Escape') {
      hidePanel();
      return;
    }

    // プロンプトコピーのショートカット
    const shortcut = getCurrentSettings().copyShortcut;
    if (e.ctrlKey === shortcut.ctrlKey &&
        e.shiftKey === shortcut.shiftKey &&
        e.altKey === shortcut.altKey &&
        e.key.toUpperCase() === shortcut.key.toUpperCase()) {
      e.preventDefault();
      copyTextToClipboard(getPromptText());
    }
  });
}

// 初期化実行
initialize();

/**
 * メッセージハンドラ
 */
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  
  // 設定の更新
  if (message && message.type === 'UPDATE_SETTINGS') {
    const settings = getCurrentSettings();
    
    if (message.setting === 'enableMetadataDisplay') {
      settings.enableMetadataDisplay = message.value;
    } else if (message.setting === 'bulkCheckMode') {
      settings.bulkCheckMode = message.value;
    } else if (message.setting === 'copyShortcut') {
      settings.copyShortcut = message.value;
    }
    
    // 設定を保存
    saveSettings(settings);
    
    // 設定変更イベントを発火
    document.dispatchEvent(new CustomEvent('d2-settings-changed', { detail: settings }));
    
    return true;
  }
  
  // デバッグ情報の出力
  if (message && message.type === 'DEBUG_INFO') {
    // デバッグ情報をコンソールに出力
    console.log('[PMV Debug]', message.label || 'デバッグ情報:');
    
    // データがある場合は詳細を出力
    if (message.data) {
      console.log(message.data);
    }
    
    // エラー情報がある場合は出力
    if (message.error) {
      console.error('[PMV Error]', message.error);
    }
  }
});
