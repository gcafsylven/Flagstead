// Crisp v2 Diorama PNG icons for all 31 Settlers II resources + UI SVG emblems
import { GOODS, GOOD_INFO } from './constants.js';
import { ASSET_QUERY } from './version.js';

const RESOURCE_SVGS = {
  [GOODS.WOOD]: `<svg viewBox="0 0 24 24"><rect x="2" y="12" width="16" height="6" rx="2.5" fill="#7a4924" stroke="#3b200d" stroke-width="1.3"/><ellipse cx="18" cy="15" rx="2.5" ry="3" fill="#d4a36a" stroke="#3b200d" stroke-width="1.2"/><rect x="5" y="6" width="15" height="6" rx="2.5" fill="#91572b" stroke="#3b200d" stroke-width="1.3"/><ellipse cx="20" cy="9" rx="2.3" ry="3" fill="#e3b87d" stroke="#3b200d" stroke-width="1.2"/><circle cx="20" cy="9" r="0.9" fill="#8f5b2d"/></svg>`,

  [GOODS.PLANK]: `<svg viewBox="0 0 24 24"><polygon points="2,14 15,6 22,9 9,17" fill="#d69a4e" stroke="#4d2f12" stroke-width="1.3"/><polygon points="2,18 15,10 22,13 9,21" fill="#eab86e" stroke="#4d2f12" stroke-width="1.3"/><line x1="6" y1="17" x2="18" y2="10" stroke="#9e6728" stroke-width="1"/></svg>`,

  [GOODS.STONE]: `<svg viewBox="0 0 24 24"><polygon points="3,16 6,7 14,4 21,9 19,19 9,20" fill="#8d969e" stroke="#363b40" stroke-width="1.4"/><polygon points="6,7 14,4 15,12 4,15" fill="#bcc5cc"/><polygon points="14,4 21,9 15,12" fill="#a2acb5"/><polygon points="15,12 21,9 19,19 9,20" fill="#6d757d"/></svg>`,

  [GOODS.GRAIN]: `<svg viewBox="0 0 24 24"><path d="M7 21 L17 5" stroke="#b5831d" stroke-width="2" stroke-linecap="round"/><path d="M12 21 L12 4" stroke="#c99524" stroke-width="2" stroke-linecap="round"/><ellipse cx="12" cy="7" rx="2.4" ry="4" fill="#f5cf47" stroke="#7d5810" stroke-width="1"/><ellipse cx="15.5" cy="9.5" rx="2.1" ry="3.5" transform="rotate(28 15.5 9.5)" fill="#f5cf47" stroke="#7d5810" stroke-width="1"/><ellipse cx="8.5" cy="10" rx="2.1" ry="3.5" transform="rotate(-25 8.5 10)" fill="#e8ba35" stroke="#7d5810" stroke-width="1"/><rect x="8.5" y="15.5" width="7" height="2.4" rx="1" fill="#b3492b"/></svg>`,

  [GOODS.FLOUR]: `<svg viewBox="0 0 24 24"><path d="M7 9 C5 12 5 19 8 20 L16 20 C19 19 19 12 17 9 L14.5 6.5 L16 4 L8 4 L9.5 6.5 Z" fill="#f2ead7" stroke="#6b5c45" stroke-width="1.4"/><path d="M9 7.5 L15 7.5" stroke="#b07638" stroke-width="2" stroke-linecap="round"/><path d="M8.5 13 Q12 15 15.5 13" fill="none" stroke="#cfc3aa" stroke-width="1.3"/></svg>`,

  [GOODS.WATER]: `<svg viewBox="0 0 24 24"><path d="M12 3 C12 3 5.5 11 5.5 15.2 A6.5 6.5 0 0 0 18.5 15.2 C18.5 11 12 3 12 3 Z" fill="#3299eb" stroke="#134573" stroke-width="1.4"/><path d="M9.5 14.5 A3 3 0 0 0 12.2 17.5" fill="none" stroke="#b8e5ff" stroke-width="1.8" stroke-linecap="round"/></svg>`,

  [GOODS.BREAD]: `<svg viewBox="0 0 24 24"><path d="M3 15 C3 9 7 6.5 12 6.5 C17 6.5 21 9 21 15 C21 18 18.5 19 12 19 C5.5 19 3 18 3 15 Z" fill="#cc7d33" stroke="#593110" stroke-width="1.4"/><path d="M5 13 C6 9.5 9 8 12 8 C15 8 18 9.5 19 13" fill="#e69e4c"/><path d="M8 9 L10 12.5 M12 8.2 L14 12 M16 9.2 L17.2 12.2" stroke="#7d4416" stroke-width="1.3" stroke-linecap="round"/></svg>`,

  [GOODS.MEAL]: `<svg viewBox="0 0 24 24"><ellipse cx="12" cy="17" rx="9" ry="3.8" fill="#d9cbb0" stroke="#5c4b34" stroke-width="1.3"/><ellipse cx="12" cy="16.2" rx="6.8" ry="2.4" fill="#b8a586"/><path d="M6.5 15 C6 10.5 9 8.5 12.5 9 C16 9.5 18 11.5 17.5 15 C16 17 8 17 6.5 15 Z" fill="#b84a1e" stroke="#4f1c08" stroke-width="1.3"/><path d="M8.5 11.5 L15.5 12.5 M9 13.8 L15 14.5" stroke="#59200a" stroke-width="1.2" stroke-linecap="round"/><path d="M9.5 6.8 Q8.5 4.8 10 3.2 M13 6.5 Q12 4.5 13.5 3 M16 7.2 Q15.2 5.4 16.5 4" fill="none" stroke="#fff2d6" stroke-width="1.3" stroke-linecap="round"/></svg>`,

  [GOODS.FISH]: `<svg viewBox="0 0 24 24"><path d="M4 12 C7 7 14 7 18 12 C14 17 7 17 4 12 Z" fill="#5ca4cc" stroke="#1d445c" stroke-width="1.4"/><polygon points="17.5,12 22,7.5 21,12 22,16.5" fill="#4689b0" stroke="#1d445c" stroke-width="1.2"/><path d="M6 12 C9 9 13 9 16 12" fill="#9ed8f5"/><circle cx="8" cy="11.2" r="1.2" fill="#162936"/></svg>`,

  [GOODS.PIG]: `<svg viewBox="0 0 24 24"><ellipse cx="12" cy="13.5" rx="7.5" ry="6" fill="#f09ca6" stroke="#753841" stroke-width="1.4"/><polygon points="6,9 4,4.5 9.5,7.5" fill="#e68591" stroke="#753841" stroke-width="1.2"/><polygon points="18,9 20,4.5 14.5,7.5" fill="#e68591" stroke="#753841" stroke-width="1.2"/><ellipse cx="12" cy="15" rx="3.4" ry="2.2" fill="#f7b7bf" stroke="#753841" stroke-width="1.1"/><circle cx="10.8" cy="15" r="0.7" fill="#753841"/><circle cx="13.2" cy="15" r="0.7" fill="#753841"/><circle cx="9" cy="11.5" r="1" fill="#2b1719"/><circle cx="15" cy="11.5" r="1" fill="#2b1719"/></svg>`,

  [GOODS.MEAT]: `<svg viewBox="0 0 24 24"><path d="M5 14 C4 9 8.5 5 14 6.5 C18 7.5 19.5 11.5 17 15.5 C15 18.5 8 18.5 5 14 Z" fill="#b83737" stroke="#4f1212" stroke-width="1.4"/><path d="M16.5 14.5 L20.5 18.5" stroke="#f0e8d5" stroke-width="3.2" stroke-linecap="round"/><circle cx="20.5" cy="18.5" r="2" fill="#f0e8d5" stroke="#7d7260" stroke-width="1"/><ellipse cx="11.5" cy="11.5" rx="3.5" ry="2.4" transform="rotate(-20 11.5 11.5)" fill="#e36d6d"/><circle cx="11" cy="11.5" r="1.2" fill="#f5edd8"/></svg>`,

  [GOODS.COAL]: `<svg viewBox="0 0 24 24"><polygon points="4,15 7,6 15,4 21,10 18,19 8,20" fill="#2d3036" stroke="#111317" stroke-width="1.4"/><polygon points="7,6 15,4 13,12 5,14" fill="#4c525c"/><polygon points="15,4 21,10 13,12" fill="#3a3f47"/></svg>`,

  [GOODS.IRON_ORE]: `<svg viewBox="0 0 24 24"><polygon points="3,16 6,6 15,4 21,11 18,19 8,20" fill="#6b6560" stroke="#2e2a27" stroke-width="1.4"/><polygon points="7,9 11,7 12,11 8,12" fill="#c76d44"/><polygon points="14,10 18,11 17,15 13,14" fill="#a85632"/><polygon points="9,15 13,15 12,18 8,17" fill="#d9875f"/></svg>`,

  [GOODS.GOLD_ORE]: `<svg viewBox="0 0 24 24"><polygon points="3,16 6,6 15,4 21,11 18,19 8,20" fill="#6b6457" stroke="#2e291f" stroke-width="1.4"/><polygon points="7,8 12,6 13,11 8,12" fill="#ffd230"/><polygon points="14,10 19,11 17,16 13,14" fill="#f0b618"/><polygon points="9,15 13,15 12,18.5 8,17.5" fill="#ffea7a"/></svg>`,

  [GOODS.IRON]: `<svg viewBox="0 0 24 24"><polygon points="3,16 7,9 17,9 21,16" fill="#778494" stroke="#2d343d" stroke-width="1.4"/><polygon points="7,9 17,9 15,12 9,12" fill="#c5d2e0"/><polygon points="3,16 9,12 15,12 21,16" fill="#596470"/></svg>`,

  [GOODS.GOLD]: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" fill="#e6aa17" stroke="#6e4b05" stroke-width="1.5"/><circle cx="12" cy="12" r="6" fill="#ffd84d" stroke="#b57d0b" stroke-width="1"/><polygon points="12,7.5 13.3,10.5 16.5,10.8 14,12.8 14.8,16 12,14.2 9.2,16 10,12.8 7.5,10.8 10.7,10.5" fill="#b87809"/></svg>`,

  [GOODS.SWORD]: `<svg viewBox="0 0 24 24"><polygon points="19,3 21,5 11,15 9,13" fill="#d9e6f2" stroke="#364654" stroke-width="1.3"/><line x1="19" y1="5" x2="10.5" y2="13.5" stroke="#ffffff" stroke-width="1"/><line x1="6.5" y1="11.5" x2="12.5" y2="17.5" stroke="#d9a126" stroke-width="2.6" stroke-linecap="round"/><line x1="8.5" y1="15.5" x2="4.5" y2="19.5" stroke="#6b3e1b" stroke-width="2.6" stroke-linecap="round"/><circle cx="4" cy="20" r="1.7" fill="#ffd230" stroke="#5c3d09" stroke-width="1"/></svg>`,

  [GOODS.SHIELD]: `<svg viewBox="0 0 24 24"><path d="M5 5 L12 3 L19 5 L19 13 C19 17.5 15.5 20 12 21.5 C8.5 20 5 17.5 5 13 Z" fill="#2d78e0" stroke="#243a59" stroke-width="1.5"/><path d="M7.5 7 L12 5.5 L16.5 7 L16.5 13 C16.5 16 14 18 12 19 C10 18 7.5 16 7.5 13 Z" fill="none" stroke="#ffd230" stroke-width="1.3"/><circle cx="12" cy="11.5" r="2.5" fill="#ffd230" stroke="#755208" stroke-width="1"/></svg>`,

  [GOODS.BEER]: `<svg viewBox="0 0 24 24"><rect x="6" y="8.5" width="10" height="12" rx="2" fill="#b86b24" stroke="#4a2709" stroke-width="1.4"/><path d="M16 11 L19 11 C20.5 11 20.5 17 19 17 L16 17" fill="none" stroke="#6e3d12" stroke-width="2"/><path d="M5.5 8.5 C5 5.5 8 4.5 9.8 6 C11 4.2 14.5 4.5 15 6.5 C16.8 6 17.2 8.5 16 9 L6 9 Z" fill="#fff7db" stroke="#a6956f" stroke-width="1.1"/><line x1="6.5" y1="12.5" x2="15.5" y2="12.5" stroke="#7a4617" stroke-width="1.2"/><line x1="6.5" y1="16.5" x2="15.5" y2="16.5" stroke="#7a4617" stroke-width="1.2"/></svg>`,

  [GOODS.DONKEY]: `<svg viewBox="0 0 24 24"><ellipse cx="11.5" cy="14" rx="6.5" ry="4.2" fill="#9c8a78" stroke="#3d3228" stroke-width="1.3"/><rect x="7" y="16.5" width="2" height="5" rx="0.8" fill="#6e5e4f"/><rect x="14.5" y="16.5" width="2" height="5" rx="0.8" fill="#6e5e4f"/><ellipse cx="17.5" cy="10.5" rx="3.2" ry="2.4" fill="#a89582" stroke="#3d3228" stroke-width="1.2"/><ellipse cx="19.5" cy="11.2" rx="1.5" ry="1.3" fill="#e0d3c3"/><path d="M16 8.5 L14.5 3.5 L17.3 7.5 Z" fill="#8c7a68" stroke="#3d3228" stroke-width="1"/><path d="M18 8.3 L18.5 3.2 L19.8 8 Z" fill="#8c7a68" stroke="#3d3228" stroke-width="1"/><rect x="9" y="10.5" width="5" height="3.2" rx="0.8" fill="#b3492b" stroke="#4a1d10" stroke-width="0.9"/><circle cx="17.5" cy="10" r="0.8" fill="#1e1712"/></svg>`,

  [GOODS.TOOL_AXE]: `<svg viewBox="0 0 24 24"><line x1="5" y1="20" x2="16.5" y2="7.5" stroke="#8a5429" stroke-width="2.8" stroke-linecap="round"/><path d="M13 5 C16.5 4 20 6.5 20.5 11 C17.5 12 14.5 11 12.5 9 Z" fill="#a8b8c7" stroke="#2d3842" stroke-width="1.3"/><path d="M18.2 6.8 C19.5 8 20 9.5 20 10.6" stroke="#eef6ff" stroke-width="1.3" fill="none"/></svg>`,

  [GOODS.TOOL_SAW]: `<svg viewBox="0 0 24 24"><path d="M4 16 L18 6 L20.5 9.5 L18 11 L17 9.8 L15.5 12.5 L14.3 11.3 L12.8 14 L11.6 12.8 L10.2 15.5 L9 14.3 L6.5 18 Z" fill="#b3c2cf" stroke="#303b45" stroke-width="1.2"/><rect x="3" y="14.5" width="4.5" height="6" rx="1.4" transform="rotate(-34 5 17)" fill="#9c5c2b" stroke="#47270e" stroke-width="1.2"/></svg>`,

  [GOODS.TOOL_PICKAXE]: `<svg viewBox="0 0 24 24"><line x1="5" y1="20" x2="16" y2="9" stroke="#8a5429" stroke-width="2.7" stroke-linecap="round"/><path d="M9.5 4.5 C13.5 4 17.5 6.5 20 11.5 L17.6 12.6 C15.8 9.2 13 7.4 9.5 7.2 Z" fill="#8b9aa8" stroke="#2c353d" stroke-width="1.3"/><rect x="13.5" y="6.2" width="3.6" height="3.2" rx="0.7" transform="rotate(42 15 8)" fill="#6d7b87" stroke="#2c353d" stroke-width="1"/></svg>`,

  [GOODS.TOOL_HAMMER]: `<svg viewBox="0 0 24 24"><line x1="5.5" y1="19.5" x2="14.5" y2="10.5" stroke="#8a5429" stroke-width="2.8" stroke-linecap="round"/><rect x="11.5" y="4.5" width="8.5" height="5.2" rx="1.1" transform="rotate(45 15.8 7.1)" fill="#7d8a96" stroke="#293038" stroke-width="1.3"/><line x1="14" y1="5.3" x2="18.5" y2="9.8" stroke="#d1dde8" stroke-width="1.2"/></svg>`,

  [GOODS.TOOL_SCYTHE]: `<svg viewBox="0 0 24 24"><path d="M7 20 L13.5 5" stroke="#8a5429" stroke-width="2.5" stroke-linecap="round"/><line x1="8.2" y1="14" x2="11.8" y2="14.6" stroke="#6b3e1b" stroke-width="2" stroke-linecap="round"/><path d="M13.5 5 C18 4.8 21.5 7.8 21.5 13 C19.2 10.2 16.5 8.5 13 8.2 Z" fill="#c7d5e2" stroke="#313c47" stroke-width="1.2"/></svg>`,

  [GOODS.TOOL_SHOVEL]: `<svg viewBox="0 0 24 24"><line x1="16.5" y1="5.5" x2="9.5" y2="13.5" stroke="#8a5429" stroke-width="2.6" stroke-linecap="round"/><path d="M15.5 3.5 L19.5 7.2" stroke="#6b3e1b" stroke-width="2.4" stroke-linecap="round"/><path d="M7.5 11.5 L11.5 15.5 L7.5 20 C5.5 21 3.2 19 4 17 Z" fill="#92a0ad" stroke="#2d363e" stroke-width="1.3"/></svg>`,

  [GOODS.TOOL_ROD]: `<svg viewBox="0 0 24 24"><path d="M4 20 Q11 10 18.5 4.5" fill="none" stroke="#9e6733" stroke-width="2.3" stroke-linecap="round"/><path d="M18.5 4.5 Q20 11 17 17.5" fill="none" stroke="#dce9f5" stroke-width="1.1"/><circle cx="17" cy="18.2" r="2" fill="#e6493e" stroke="#631b16" stroke-width="1"/><path d="M17 16.2 A2 2 0 0 1 19 18.2 L15 18.2 A2 2 0 0 1 17 16.2 Z" fill="#ffffff"/></svg>`,

  [GOODS.TOOL_BOW]: `<svg viewBox="0 0 24 24"><path d="M7 4 C14.5 6 16.5 11 14 19.5" fill="none" stroke="#8f5524" stroke-width="2.5" stroke-linecap="round"/><line x1="7.2" y1="4.5" x2="13.8" y2="19.2" stroke="#e6dcc8" stroke-width="1.1"/><line x1="5" y1="14.5" x2="19.5" y2="7.5" stroke="#c98e4b" stroke-width="1.6" stroke-linecap="round"/><polygon points="20.5,7 17.2,6.8 18.6,9.5" fill="#d0dce6" stroke="#2e3842" stroke-width="0.9"/></svg>`,

  [GOODS.TOOL_CLEAVER]: `<svg viewBox="0 0 24 24"><rect x="8.5" y="5" width="11" height="9" rx="1.4" transform="rotate(-18 14 9.5)" fill="#c9d6e2" stroke="#313b45" stroke-width="1.3"/><circle cx="17.5" cy="7.5" r="1.1" fill="#46525e"/><line x1="4.5" y1="18.5" x2="10.2" y2="14.2" stroke="#784620" stroke-width="3.2" stroke-linecap="round"/></svg>`,

  [GOODS.TOOL_ROLLING_PIN]: `<svg viewBox="0 0 24 24"><rect x="6" y="8.5" width="12" height="7" rx="2.8" transform="rotate(-35 12 12)" fill="#e3b171" stroke="#613b16" stroke-width="1.3"/><line x1="4" y1="17.6" x2="7.5" y2="15.2" stroke="#9e622b" stroke-width="3" stroke-linecap="round"/><line x1="16.5" y1="8.8" x2="20" y2="6.4" stroke="#9e622b" stroke-width="3" stroke-linecap="round"/></svg>`,

  [GOODS.TOOL_TONGS]: `<svg viewBox="0 0 24 24"><path d="M5 12 L19 12 L17 19.5 C16.5 20.8 7.5 20.8 7 19.5 Z" fill="#5e6873" stroke="#22272c" stroke-width="1.4"/><ellipse cx="12" cy="12" rx="7" ry="2.2" fill="#f59b25" stroke="#5e320b" stroke-width="1.1"/><path d="M9 9.5 Q10 6 12 7.5 Q14 5.5 15 9.5" fill="none" stroke="#ffdf6e" stroke-width="1.5" stroke-linecap="round"/></svg>`,

  soldier: `<svg viewBox="0 0 24 24"><path d="M12 3 C8 3 6.5 6 6.5 9 L17.5 9 C17.5 6 16 3 12 3 Z" fill="#d93838" stroke="#5e1313" stroke-width="1.1"/><path d="M6 12 C6 8 8.5 6.5 12 6.5 C15.5 6.5 18 8 18 12 L18 17 L15 19 L15 14 L9 14 L9 19 L6 17 Z" fill="#c5cfd9" stroke="#39434d" stroke-width="1.3"/><rect x="8.5" y="10.5" width="7" height="2" rx="0.8" fill="#ffd230"/></svg>`,

  food: `<svg viewBox="0 0 24 24"><path d="M3 16 C3 10.5 7 8 12 8 C17 8 21 10.5 21 16 C21 19 18 20 12 20 C6 20 3 19 3 16 Z" fill="#cc7d33" stroke="#593110" stroke-width="1.4"/><path d="M6 14 C7 11 9.5 9.5 12 9.5 C14.5 9.5 17 11 18 14" fill="#e69e4c"/><path d="M9 10.5 L10.5 13.5 M13 10 L14.5 13" stroke="#7d4416" stroke-width="1.3" stroke-linecap="round"/></svg>`,

  settler: `<svg viewBox="0 0 24 24"><circle cx="9" cy="7.5" r="3.4" fill="#fad4a8" stroke="#633c1e" stroke-width="1.2"/><path d="M4 19.5 C4 14.5 6 12.2 9 12.2 C12 12.2 14 14.5 14 19.5 Z" fill="#3a80d6" stroke="#1b4275" stroke-width="1.2"/><circle cx="16.2" cy="8.5" r="3" fill="#fad4a8" stroke="#633c1e" stroke-width="1.2"/><path d="M12.2 19.5 C12.5 15 14 13 16.2 13 C18.5 13 20 15 20.5 19.5 Z" fill="#d96b43" stroke="#692d17" stroke-width="1.2"/></svg>`,

  school: `<svg viewBox="0 0 24 24"><path d="M4 6 L12 4 L20 6 L20 18 L12 16 L4 18 Z" fill="#f7eed7" stroke="#5e4321" stroke-width="1.4"/><line x1="12" y1="4" x2="12" y2="16" stroke="#8c6734" stroke-width="1.3"/><line x1="6.5" y1="9" x2="10.2" y2="8.4" stroke="#7a5e3b" stroke-width="1.1"/><line x1="6.5" y1="12.2" x2="10.2" y2="11.6" stroke="#7a5e3b" stroke-width="1.1"/><line x1="13.8" y1="8.4" x2="17.5" y2="9" stroke="#7a5e3b" stroke-width="1.1"/><line x1="13.8" y1="11.6" x2="17.5" y2="12.2" stroke="#7a5e3b" stroke-width="1.1"/></svg>`,
};

export function getResourceIconHTML(goodType, size = 16) {
  if (GOOD_INFO[goodType]) {
    return `<img class="res-png-icon" src="assets/resources/${goodType}.png?${ASSET_QUERY}" width="${size}" height="${size}" style="width:${size}px;height:${size}px;object-fit:contain;vertical-align:middle;display:inline-block;" alt="${GOOD_INFO[goodType].name}" />`;
  }
  const svg = RESOURCE_SVGS[goodType];
  if (!svg) return '';
  return `<span class="res-svg-icon" style="width:${size}px;height:${size}px;">${svg}</span>`;
}
