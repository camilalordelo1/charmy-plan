import { CLUB_CHANNEL } from "../utils/post-filter.js";
import { clubFormat } from "./club-chat.js";
import { esc } from "../utils/html.js";

export function card(p, list = false) {
  const format = p.channel === CLUB_CHANNEL ? clubFormat(p) : p.format;
  return `<button class="post" data-id="${esc(p.id)}" data-status="${esc(p.status)}"><span class="posttop"><span>${list ? esc(p.date.slice(8)) + "/12 · " : ""}${esc(p.channel)}</span><span>${esc(p.time)}</span></span><strong>${esc(p.title)}</strong><small>${esc(format)} · ${esc(p.status)}</small></button>`;
}
