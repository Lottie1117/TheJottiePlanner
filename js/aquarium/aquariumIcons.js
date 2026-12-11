/**
 * Aquarium — line icons
 * ─────────────────────
 * One small set of soft, rounded outline icons (24 × 24, 1.75 stroke, round ends) used
 * wherever an icon helps: tool tiles, today's jobs, notes, header buttons, journal rows.
 * They take the text colour (or the sea-glass tint via CSS), so they suit light and dark.
 *
 *   aqIcon('drop')        → <svg …> for a named icon
 *   aqIco('💧')           → the line icon for an emoji the app used to show, or the emoji itself
 *                            when there's no match (your own task icons, tank icons, foods)
 */

const AQ_ICONS = {
  feed: '<rect x="5.5" y="6.5" width="13" height="3" rx="1"/><path d="M6.8 9.5l1 9.6a1.6 1.6 0 0 0 1.6 1.4h5.2a1.6 1.6 0 0 0 1.6-1.4l1-9.6"/><path d="M10 3.2h.01M13.5 2.6h.01M15.8 4h.01"/>',
  drop: '<path d="M12 3.5c-3.2 4.2-5.6 7.3-5.6 10.3a5.6 5.6 0 0 0 11.2 0c0-3-2.4-6.1-5.6-10.3z"/><path d="M9.4 14.2a2.7 2.7 0 0 0 2.4 2.6"/>',
  test: '<path d="M9 3.5h6"/><path d="M10 3.5v13.2a2 2 0 0 0 4 0V3.5"/><path d="M10 11.5h4"/>',
  gravel: '<ellipse cx="7.5" cy="17" rx="3.5" ry="2.3"/><ellipse cx="15.5" cy="17.4" rx="4" ry="2.4"/><ellipse cx="11.5" cy="12.4" rx="3.2" ry="2.1"/>',
  glass: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 14.5l5-5M11 17l5.5-5.5"/>',
  filter: '<path d="M12 12.2a1.6 1.6 0 1 1 1.6-1.6 3.6 3.6 0 1 1-3.6 3.6A5.6 5.6 0 1 1 15.6 8.6"/>',
  leaf: '<path d="M5 19c0-8.2 6-14 14-14 0 8.2-5.8 14-14 14z"/><path d="M5 19l7.5-7.5"/>',
  bottle: '<path d="M10 3h4v3l1.6 2.2V19a2 2 0 0 1-2 2h-3.2a2 2 0 0 1-2-2V8.2L10 6z"/><path d="M8.4 12.5h7.2"/>',
  pill: '<g transform="rotate(-45 12 12)"><rect x="3.5" y="8.8" width="17" height="6.4" rx="3.2"/><path d="M12 8.8v6.4"/></g>',
  moon: '<path d="M19.5 14.6A7.8 7.8 0 1 1 9.4 4.5a6.2 6.2 0 0 0 10.1 10.1z"/>',
  sun: '<circle cx="12" cy="12" r="3.8"/><path d="M12 3v1.8M12 19.2V21M3 12h1.8M19.2 12H21M5.6 5.6l1.3 1.3M17.1 17.1l1.3 1.3M5.6 18.4l1.3-1.3M17.1 6.9l1.3-1.3"/>',
  cycle: '<path d="M19.5 12a7.5 7.5 0 0 1-13 5.1M4.5 12a7.5 7.5 0 0 1 13-5.1"/><path d="M17.8 3.5v3.6h-3.6M6.2 20.5v-3.6h3.6"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".6" fill="currentColor"/>',
  calendar: '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  toolbox: '<rect x="3.5" y="8" width="17" height="11.5" rx="2.5"/><path d="M9 8V6.2A1.2 1.2 0 0 1 10.2 5h3.6A1.2 1.2 0 0 1 15 6.2V8M3.5 13h17M10.5 13v1.6h3V13"/>',
  settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
  pencil: '<path d="M4.5 19.5l.9-3.8L15.8 5.3a1.9 1.9 0 0 1 2.7 0l.2.2a1.9 1.9 0 0 1 0 2.7L8.3 18.6z"/><path d="M13.8 7.3l2.9 2.9"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M19.5 19.5l-4.2-4.2"/>',
  gift: '<rect x="4.5" y="10.5" width="15" height="9.5" rx="1.8"/><rect x="3.5" y="7" width="17" height="3.5" rx="1.2"/><path d="M12 7v13M12 7c-1.2-2.8-4.6-3.1-4.6-1 0 1 1.3 1 4.6 1zM12 7c1.2-2.8 4.6-3.1 4.6-1 0 1-1.3 1-4.6 1z"/>',
  download: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14"/>',
  share: '<path d="M12 15V4M8 7.8L12 4l4 3.8M6.5 11.5v6.3a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2v-6.3"/>',
  camera: '<rect x="3.5" y="7" width="17" height="12.5" rx="2.8"/><path d="M8.8 7l1.3-2.2h3.8L15.2 7"/><circle cx="12" cy="13.2" r="3.3"/>',
  list: '<path d="M9 7h11M9 12h11M9 17h11"/><path d="M4.5 7h.01M4.5 12h.01M4.5 17h.01"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.8"/><rect x="13" y="4" width="7" height="7" rx="1.8"/><rect x="4" y="13" width="7" height="7" rx="1.8"/><rect x="13" y="13" width="7" height="7" rx="1.8"/>',
  basket: '<path d="M4 10h16l-1.4 8.6a2 2 0 0 1-2 1.7H7.4a2 2 0 0 1-2-1.7z"/><path d="M8.5 10l3-5.5M15.5 10l-3-5.5M9.5 13.5v3.2M14.5 13.5v3.2"/>',
  tap: '<path d="M4 8.5h8.5a3 3 0 0 1 3 3V13"/><path d="M4 12h5.5M4 8.5V12M10 8.5V5.5M7.5 5.5h5"/><path d="M15.5 17v.4M15.5 20v.4"/>',
  bubbles: '<circle cx="8.5" cy="15" r="4"/><circle cx="16" cy="8.5" r="2.6"/><circle cx="17" cy="16.5" r="1.6"/>',
  clipboard: '<rect x="5" y="4.5" width="14" height="16" rx="2.5"/><rect x="9" y="3" width="6" height="3.2" rx="1"/><path d="M9 11h6M9 15h4"/>',
  sparkle: '<path d="M12 3.5l1.7 5 5 1.7-5 1.7-1.7 5-1.7-5-5-1.7 5-1.7z"/><path d="M18.5 15.5l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z"/>',
  fish: '<path d="M2.8 12c2.5-3.9 6.4-5.9 10.3-5.5 3 .3 5 2.4 6 5.5-1 3.1-3 5.2-6 5.5-3.9.4-7.8-1.6-10.3-5.5z"/><path d="M19.1 12l2.4-3.3v6.6z"/><circle cx="7.2" cy="11.2" r=".7" fill="currentColor"/>',
  home: '<path d="M4 11l8-6.8 8 6.8"/><path d="M6.2 9.4V19.5h11.6V9.4"/><path d="M10 19.5v-5h4v5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  bell: '<path d="M6.2 16.5V11a5.8 5.8 0 0 1 11.6 0v5.5l1.5 2H4.7z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
  alert: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5.5"/><path d="M12 16.3h.01"/>',
  tv: '<rect x="3" y="5" width="18" height="12" rx="2.5"/><path d="M9 20.5h6M12 17v3.5"/>',
  wave: '<path d="M3 9.5c3-2.2 6 2.2 9 0s6 2.2 9 0M3 15c3-2.2 6 2.2 9 0s6 2.2 9 0"/>',
  heater: '<path d="M12 3c3 3.8 6 6.4 6 10.3a6 6 0 0 1-12 0c0-2.4 1.4-4 3-5.5 0 2 .9 3.1 2 3.1 0-3 0-5 1-7.9z"/>',
  light: '<path d="M9.2 17.5h5.6M10.2 20.5h3.6"/><path d="M12 3.5a6 6 0 0 0-3.6 10.8c.7.5 1 1.3 1 2.1v1.1h5.2v-1.1c0-.8.3-1.6 1-2.1A6 6 0 0 0 12 3.5z"/>',
  air: '<path d="M3.5 9h10.8a3 3 0 1 0-3-3"/><path d="M3.5 13.5h14.3a3 3 0 1 1-3 3"/>',
  thermo: '<path d="M10 4.5a2 2 0 0 1 4 0v9.2a4 4 0 1 1-4 0z"/><path d="M12 9v6.5"/>',
  wrench: '<path d="M14.6 4.2a4.6 4.6 0 0 0-4.3 6.2L4.2 16.5l3.3 3.3 6.1-6.1a4.6 4.6 0 0 0 6.2-4.3l-2.9 1-2.6-2.6z"/>',
  book: '<path d="M5 5.2A2.2 2.2 0 0 1 7.2 3H19v15H7.2A2.2 2.2 0 0 0 5 20.2z"/><path d="M5 20.2A2.2 2.2 0 0 0 7.2 22.5H19V18"/>',
  cross: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/>',
  hand: '<path d="M8.5 12V6.5a1.5 1.5 0 0 1 3 0V11M11.5 10.5V5a1.5 1.5 0 0 1 3 0v6M14.5 10.5V7a1.5 1.5 0 0 1 3 0v6.5a6.5 6.5 0 0 1-6.5 6.5h-.6a5.4 5.4 0 0 1-4.3-2.2l-2.7-3.7a1.5 1.5 0 0 1 2.3-1.9L8.5 14"/>',
  heart: '<path d="M12 19.5s-7.5-4.4-7.5-9.7A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 2.4c0 5.3-7.5 9.7-7.5 9.7z"/>',
  star: '<path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z"/>',
  close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
};

/** Emojis the app used to show as icons → their line icon. Anything else stays as it is. */
const AQ_EMOJI_ICON = {
  '🍤': 'feed', '💧': 'drop', '🧪': 'test', '🧹': 'gravel', '🪟': 'glass', '🌀': 'filter', '🌿': 'leaf', '🌱': 'leaf', '🍃': 'leaf',
  '🧴': 'bottle', '💊': 'pill', '🌙': 'moon', '🏖': 'sun', '🏖️': 'sun', '🔄': 'cycle', '🎯': 'target', '🗓️': 'calendar', '🗓': 'calendar', '📅': 'calendar',
  '🧰': 'toolbox', '⚙': 'settings', '⚙️': 'settings', '✎': 'pencil', '✏️': 'pencil', '＋': 'plus', '+': 'plus', '🌈': 'heart', '🏡': 'home', '🔀': 'cycle', '🔍': 'search', '🎁': 'gift', '⬇': 'download', '⬇️': 'download',
  '📤': 'share', '📷': 'camera', '📸': 'camera', '🛒': 'basket', '🧺': 'basket', '🚰': 'tap', '🫧': 'bubbles', '📋': 'clipboard', '✨': 'sparkle',
  '🐟': 'fish', '🐠': 'fish', '🏠': 'home', '✅': 'check', '⏰': 'bell', '🔔': 'bell', '📺': 'tv', '🌊': 'wave', '🔥': 'heater', '💡': 'light',
  '💨': 'air', '🌡️': 'thermo', '🌡': 'thermo', '🔧': 'wrench', '📖': 'book', '🏥': 'cross', 'ℹ️': 'info', '🎉': 'sparkle', '🎂': 'sparkle', '🌟': 'star',
  '✋': 'hand', '🟢': 'leaf', '🔌': 'wrench', '☰': 'list', '▦': 'grid', '🗑': 'close', '🗑️': 'close',
};

function aqIcon(name, cls) {
  const body = AQ_ICONS[name]; if (!body) return '';
  return `<svg class="aq-ico${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}
/** The line icon for an emoji, or the emoji itself (escaped) when there's no line icon for it. */
function aqIco(emoji, cls) {
  const e = String(emoji || '').trim();
  const name = AQ_EMOJI_ICON[e] || AQ_EMOJI_ICON[e.replace(/️/g, '')];
  return name ? aqIcon(name, cls) : `<span class="aq-ico-emoji${cls ? ' ' + cls : ''}" aria-hidden="true">${typeof aqEsc === 'function' ? aqEsc(e) : e}</span>`;
}

Object.assign(window, { AQ_ICONS, AQ_EMOJI_ICON, aqIcon, aqIco });
