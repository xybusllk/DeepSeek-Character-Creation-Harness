import { CHAR, PATH_LABEL, modeInfo } from './lib.mjs';
export const MODE_MAINCS = ['char-lin-jingyuan','char-shouyueren'];
export function actualModeKey(charId, mode) {
  if (charId === 'char-lin-jingyuan') return mode === 'lightning' ? 'lightning' : 'physical';
  if (charId === 'char-shouyueren') return mode === 'winderosion' ? 'winderosion' : 'windsurge';
  return 'default';
}
export function unitKeyFor(charId, mode) { return charId + '::' + actualModeKey(charId, mode); }
const MAKE = (charId, modeKey, mode, label, modeShort) => { const mi = modeInfo(charId, mode); return { key: charId + '::' + modeKey, charId, name: CHAR[charId].name, modeKey, mode: mode || null, modeName: mi.modeName, modeShort, mainCLabel: label || CHAR[charId].name, path: CHAR[charId].path, pathLabel: PATH_LABEL[CHAR[charId].path], element: mi.element, isPathMainC: CHAR[charId].path === 'dps', isModeMainC: CHAR[charId].path !== 'dps' && MODE_MAINCS.includes(charId), isModeVariant: MODE_MAINCS.includes(charId), portrait: `portraits/${charId}.png` }; };
export const MAIN_UNIT_LIST = [
  MAKE('char-alice','default',null,'爱丽丝'),
  MAKE('char-belrand','default',null,'贝尔兰德'),
  MAKE('char-k','default',null,'『K』'),
  MAKE('char-karni','default',null,'卡尔尼菲琪亚'),
  MAKE('char-lin-jingyuan','physical',null,'征战林靖远','征战'),
  MAKE('char-lin-jingyuan','lightning','lightning','肃清林靖远','肃清'),
  MAKE('char-lorenza-venn','default',null,'洛伦莎·维恩'),
  MAKE('char-vera','default',null,'薇拉·约克'),
  MAKE('char-xingyao-darknight','default',null,'千语星遥·至暗长夜'),
  MAKE('char-xingyao-star-oath','default',null,'千语星遥·群星誓约'),
  MAKE('char-shouyueren','windsurge',null,'风涌守约人','风涌'),
  MAKE('char-shouyueren','winderosion','winderosion','风蚀守约人','风蚀'),
];
export const MAIN_UNITS = Object.fromEntries(MAIN_UNIT_LIST.map(u => [u.key, u]));
export function unitFor(charId, mode) { return MAIN_UNITS[unitKeyFor(charId, mode)] || null; }
export function unitByKey(key) { return MAIN_UNITS[key] || null; }
export function unitLabelFor(charId, mode) { const u = unitFor(charId, mode); return u ? u.mainCLabel : CHAR[charId].name; }
