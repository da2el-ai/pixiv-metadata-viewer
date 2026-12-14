/**
 * メタデータボタン
 * メタデータのある画像に枠線と「META」ボタンを付ける処理を担当
 */

// ボタンのクラス名
const BUTTON_CLASS = 'd2-meta-btn';

// 枠線のクラス名
const IMAGE_CLASS = 'd2-meta-metaimage';

// パネルに表示中の画像URL（ボタンの強調表示用）
let activeImageUrl: string | null = null;

/**
 * ボタンを置く基準の要素を取得
 * 画像を囲む直近の <a> があればそれを、なければ画像自身を返す
 * （<a> の中にボタンを置くとクリックでページ移動してしまうため）
 */
function getReferenceElement(imgElement: HTMLImageElement): HTMLElement {
  return imgElement.closest('a') ?? imgElement;
}

/**
 * 基準要素の直後にある既存のボタンを取得
 */
function findButton(reference: HTMLElement): HTMLButtonElement | null {
  const next = reference.nextElementSibling;
  if (next && next.classList.contains(BUTTON_CLASS)) {
    return next as HTMLButtonElement;
  }
  return null;
}

/**
 * ボタンの強調表示を画像URLに合わせて更新
 */
function updateActiveState(button: HTMLElement): void {
  if (activeImageUrl && button.dataset.url === activeImageUrl) {
    button.setAttribute('data-active', 'true');
  } else {
    button.removeAttribute('data-active');
  }
}

/**
 * メタデータボタンを作成（既にあれば画像URLを更新）
 */
export function createBadge(
  imgElement: HTMLImageElement,
  imageUrl: string,
  onClick: (imageUrl: string) => void
): void {
  // 画像に枠線を付ける
  imgElement.classList.add(IMAGE_CLASS);

  const reference = getReferenceElement(imgElement);
  const parent = reference.parentElement;
  if (!parent) return;

  // 既存のボタンがあれば画像URLだけ更新する
  // （pixivは同じ枠を別の作品に使い回すことがあるため）
  let button = findButton(reference);
  if (button) {
    button.dataset.url = imageUrl;
    updateActiveState(button);
    return;
  }

  // ボタン要素を作成
  button = document.createElement('button');
  button.type = 'button';
  button.className = BUTTON_CLASS;
  button.textContent = 'META';
  button.title = 'メタデータを表示';
  button.dataset.url = imageUrl;

  button.addEventListener('click', (e) => {
    // ページ移動や pixiv 側のクリック処理を止める
    e.preventDefault();
    e.stopPropagation();
    const url = (e.currentTarget as HTMLElement).dataset.url;
    if (url) {
      onClick(url);
    }
  });

  // ボタンを画像の上に重ねるため、親要素を基準位置にする
  if (window.getComputedStyle(parent).position === 'static') {
    parent.style.position = 'relative';
  }

  // 基準要素の弟要素として追加
  reference.after(button);
  updateActiveState(button);
}

/**
 * メタデータボタンと枠線を外す
 */
export function removeBadge(imgElement: HTMLImageElement): void {
  imgElement.classList.remove(IMAGE_CLASS);
  findButton(getReferenceElement(imgElement))?.remove();
}

/**
 * パネルに表示中の画像を設定し、ボタンの強調表示を更新
 */
export function setActiveImage(imageUrl: string | null): void {
  activeImageUrl = imageUrl;
  document.querySelectorAll<HTMLElement>(`.${BUTTON_CLASS}`).forEach(updateActiveState);
}
