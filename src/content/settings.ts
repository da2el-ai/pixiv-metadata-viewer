/**
 * 設定
 * コンテンツスクリプトから共通設定モジュールを使うための窓口
 * （設定画面は popup が担当する）
 */
import { Settings, loadSettings, saveSettings, getCurrentSettings } from '../shared/settings';

export { loadSettings, saveSettings, getCurrentSettings };
export type { Settings };
