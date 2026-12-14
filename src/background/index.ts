/**
 * バックグラウンドスクリプト
 * メタデータの取得と解析を担当
 */
import { fetchAndParseMetadata } from './parseMetadata';
import { sendDebugInfo } from './utils';

// ポップアップはmanifest.jsonで指定するため、onClickedイベントは不要

// 失敗時は reason を返す（content側の MetadataFetchError で判定）
// - not_png: PNG画像が見つからない（JPEGなど別形式の可能性）
// - error: その他のエラー

/**
 * メッセージハンドラ
 */
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message && message.type === 'GET_METADATA') {
    (async () => {
      try {
        const { imageUrls } = message;
        const tabId = sender.tab?.id;

        if (!imageUrls || !Array.isArray(imageUrls) || imageUrls.length === 0) {
          if (tabId) {
            sendDebugInfo(tabId, 'メタデータ取得エラー', null, '有効な画像URLが指定されていません');
          }
          sendResponse({ success: false, reason: 'error', error: '有効な画像URLが指定されていません' });
          return;
        }

        // 画像URLを順番に試行
        for (const url of imageUrls) {
          try {
            const metadata = await fetchAndParseMetadata(url);
            sendResponse({ success: true, metadata, url });
            return;
          } catch (err: any) {
            // 404の場合は次のURLを試す、それ以外はエラー
            if (err.message.includes('HTTP 404')) {
              continue;
            }
            throw err;
          }
        }

        // すべてのURLが404だった（PNG画像が存在しない）
        sendResponse({ success: false, reason: 'not_png', error: 'PNG画像が見つかりません' });
      } catch (e: any) {
        sendResponse({ success: false, reason: 'error', error: e.message || String(e) });
      }
    })();
    return true; // 非同期レスポンス
  }
});
