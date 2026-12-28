// Shared small HTML helpers for Settlers II UI popups & modals.
import { GOODS } from '../constants.js';
import { getResourceIconHTML } from '../icons.js';

export function actBtn(ico, label, attrs = '', cls = '') {
  return `<button class="action-btn ${cls}" ${attrs}><span class="ab-ico">${ico}</span><span class="ab-lbl">${label}</span></button>`;
}

export function swordSlotHTML(n, target) {
  return `<button class="sword-slot ${n <= target ? 'on' : ''}" data-garrison-set="${n}" title="${n} soldier${n > 1 ? 's' : ''}">${getResourceIconHTML(GOODS.SWORD, 26)}<span class="sword-n">${n}</span></button>`;
}
