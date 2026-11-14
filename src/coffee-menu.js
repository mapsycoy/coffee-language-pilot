// Figma 297:250: visual profile, not a measured flavor intensity scale.
export const FIRST_COFFEE_NAME = 'Lowkey Champagne Blend';
export const POST_COFFEE_NAME = 'Lowkey Blend';
export const CHAMPAGNE_SPECTRUM = 'lowkey-champagne-v1';
export const LOWKEY_BLEND_SPECTRUM = 'lowkey-blend-figma-305-267-v1';
export const LOWKEY_BLEND_ASSET = '/public/lowkey-blend-spectrum.svg';
export const CHAMPAGNE_GRADIENT = 'linear-gradient(90deg,#ec3038 0%,#e83652 22.115%,#8e1c55 50.962%,#6a2a1b 74.519%,#f3684b 100%)';

export function coffeeMenu(name) {
  const normalized=name.trim();
  const champagne=/^(?:lowkey\s+)?champagne\s+blend$/i.test(normalized) || /^(?:로우키\s*)?샴페인\s*블렌드$/.test(normalized);
  const lowkey=/^lowkey\s+blend$/i.test(normalized)||/^로우키\s*블렌드$/.test(normalized);
  return {name:normalized,...(champagne?{spectrum:CHAMPAGNE_SPECTRUM}:lowkey?{spectrum:LOWKEY_BLEND_SPECTRUM}:{})};
}

export function coffeeMenuMarkup(menu,escapeHTML) {
  const champagne=menu.spectrum===CHAMPAGNE_SPECTRUM || (!menu.spectrum&&coffeeMenu(menu.name).spectrum===CHAMPAGNE_SPECTRUM);
  const lowkey=menu.spectrum===LOWKEY_BLEND_SPECTRUM || (!menu.spectrum&&coffeeMenu(menu.name).spectrum===LOWKEY_BLEND_SPECTRUM);
  const spectrum=lowkey?`<img class="menu-spectrum menu-spectrum--asset" src="${LOWKEY_BLEND_ASSET}" width="219" height="30" alt="메뉴 컬러칩">`:`<div class="menu-spectrum" role="img" aria-label="메뉴 컬러칩"${champagne?` style="--menu-spectrum:${CHAMPAGNE_GRADIENT}"`:''}></div>`;
  return `<div class="coffee-menu${champagne||lowkey?' coffee-menu--profile':''}"><h2>${escapeHTML(menu.name)}</h2>${spectrum}</div>`;
}
