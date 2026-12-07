/** Open CCP's character picker large enough for the roster and Authorize / Switch Account. */
export function openEveSsoPopup(url: string): Window | null {
  // `availLeft` / `availTop` are on the browser Screen object. This TypeScript DOM lib omits them.
  const screen = window.screen as Screen & { availLeft?: number; availTop?: number };
  const availW = screen.availWidth || 1200;
  const availH = screen.availHeight || 900;
  const width = Math.min(1200, Math.max(960, availW - 48));
  const height = Math.min(1040, Math.max(900, availH - 72));
  const clampedW = Math.min(width, availW);
  const clampedH = Math.min(height, availH);
  const left = Math.max(0, Math.floor((availW - clampedW) / 2 + (screen.availLeft ?? 0)));
  const top = Math.max(0, Math.floor((availH - clampedH) / 2 + (screen.availTop ?? 0)));
  return window.open(
    url,
    "eve-sso",
    `width=${clampedW},height=${clampedH},left=${left},top=${top},scrollbars=yes,resizable=yes`,
  );
}
