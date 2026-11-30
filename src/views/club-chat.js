import { uploaded } from "../services/uploads.js";
import { esc } from "../utils/html.js";

export function clubFormat(post) {
  if (["Mensagem", "Áudio", "Enquete"].includes(post.format)) return post.format;
  const heading = post.notes?.trim().split("\n", 1)[0] || "";
  if (/\benquete\b/i.test(heading)) return "Enquete";
  if (/\baudio\b/i.test(heading.normalize("NFD").replace(/\p{M}/gu, ""))) return "Áudio";
  return "Mensagem";
}

function attachmentMarkup(post) {
  const item = uploaded(post);
  if (!item?.url) return "";
  const src = esc(item.url);
  if (item.type.startsWith("audio/")) {
    return `<audio controls preload="none" src="${src}" aria-label="${esc(post.title)}"></audio>`;
  }
  if (item.type.startsWith("video/")) {
    return `<video controls playsinline preload="none" src="${src}" aria-label="${esc(post.title)}"></video>`;
  }
  if (item.type.startsWith("image/")) {
    return `<a class="club-image" href="${src}" target="_blank" rel="noopener" aria-label="Ampliar imagem de ${esc(post.title)}"><img src="${src}" loading="lazy" alt="${esc(post.title)}"></a>`;
  }
  return "";
}

function notesMarkup(notes) {
  const lines = notes.split("\n").filter(line => line.trim());
  if (!notes) return "";
  if (lines.length <= 3 && notes.length <= 200) {
    return `<p class="club-text">${esc(notes)}</p>`;
  }
  const summary = lines.slice(0, 2).join(" ").slice(0, 160).trim();
  return `<details class="club-notes">
    <summary><span>${esc(summary)}…</span><small>Ler mensagem</small></summary>
    <p class="club-text">${esc(notes)}</p>
  </details>`;
}

function messageMarkup(post, firstOfDay) {
  const format = clubFormat(post);
  const media = attachmentMarkup(post);
  const notes = (post.notes || "").trim();
  return `${firstOfDay ? `<li class="club-date"><time datetime="${esc(post.date)}">${esc(post.date.slice(8))}/${esc(post.date.slice(5, 7))}</time></li>` : ""}
    <li class="club-entry">
      <article class="club-message">
        <p class="club-format">${format}${format === "Áudio" && !uploaded(post)?.type.startsWith("audio/") ? " · gravação pendente" : ""}</p>
        <h3>${esc(post.title)}</h3>
        ${media}
        ${notesMarkup(notes)}
      </article>
      <div class="club-meta">
        <span>${esc(post.time)} · ${esc(post.status)}</span>
        <button type="button" data-club-edit="${esc(post.id)}" aria-label="Editar ${esc(post.title)}">Editar</button>
      </div>
    </li>`;
}

export function clubChatMarkup(posts) {
  if (!posts.length) return '<p class="empty">Nenhuma mensagem do Clube Charmy para estes filtros.</p>';
  return `<section class="club-chat" aria-label="Prévia do canal de transmissão">
    <header class="club-chat-header">
      <img src="src/assets/charmy-logo.png" alt="">
      <div><strong>Clube Charmy</strong><span>Prévia do canal de transmissão</span></div>
    </header>
    <ol class="club-messages">${posts.map((post, index) => messageMarkup(post, post.date !== posts[index - 1]?.date)).join("")}</ol>
  </section>`;
}
