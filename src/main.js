import { monthlyKpis } from "./views/monthly-kpis.js";
import { clubChatMarkup, clubFormat } from "./views/club-chat.js";
import { openHighlight, initializeHighlights } from "./views/highlights.js";
import { mountPostCarousel } from "./views/post-carousel.js";
import { createPostViewer } from "./views/post-viewer.js?v=caption-2";
import { postArtwork, applyArtworkFormat } from "./data/post-artworks.js";
import { mountTiktokPreview } from "./views/tiktok-preview.js";
import {
  loadUploads,
  registerSyncedUploads,
  uploaded,
  isVideoUpload,
  storeUpload,
  saveUploadToFolder,
} from "./services/uploads.js";
await loadUploads();
import { tiktokFeedMarkup } from "./views/tiktok-feed.js";
import { imagePreview } from "./utils/image-preview.js";
import { postProposal, needsProduction } from "./services/post-proposal.js";
import { postMedia } from "./data/post-media.js";
import { feedMarkup, coverUrl, postCaption } from "./views/instagram-feed.js";
import { mediaPreviews } from "./data/media-previews.js";
import { CLUB_CHANNEL, matchesPostCategory } from "./utils/post-filter.js";
import { notionPosts } from "./data/notion-posts.js";
import { openMediaLibrary } from "./views/media-library.js";
import { suggestions } from "./data/posts.js";
import { loadLegacyPosts, readCalendar, savePosts } from "./services/storage.js";
import { card } from "./views/post-card.js";

const $ = (selector) => document.querySelector(selector);
const openMonthlyKpis = monthlyKpis();
const legacyPosts = loadLegacyPosts(null);
let posts = (legacyPosts ?? [...notionPosts, ...suggestions]).map(applyArtworkFormat);
let syncing = false;
let loaded = false;
let restoredLocal = false;

async function refreshCalendar() {
  if (syncing || $("#editor").open) return;
  if (view === "club" && ($("#calendar details[open]") ||
    [...$("#calendar").querySelectorAll("audio, video")].some(player => !player.paused))) return;
  syncing = true;
  try {
    const remote = await readCalendar();
    if (remote) posts = remote.map(applyArtworkFormat);
    await registerSyncedUploads(posts);
    $("#restoreLocal").hidden = !legacyPosts || restoredLocal;
    loaded = true;
    $("#syncStatus").textContent = "";
    render();
  } catch (error) {
    $("#syncStatus").textContent = error.message;
  } finally {
    syncing = false;
  }
}
let view = "grid";
let ideas = false;
let kpis = false;
let media = false;
let editing = null;
let editEnabled = false;
let mediaPending = false;
let draftUploadId = "";
let videoConversionController = null;
const postViewer = createPostViewer(post => openEditor(post.id));

async function save(nextPosts) {
  if (syncing || !loaded) {
    alert("Aguarde o carregamento do calendário online.");
    return false;
  }
  syncing = true;
  try {
    const prepared = await Promise.all(nextPosts.map(async post => {
      const item = uploaded(post);
      if (!post.uploadId || post.upload || !item?.file) return post;
      const synced = await storeUpload(item.id, item.file, item.originalFile);
      return { ...post, upload: { name: synced.name, type: synced.type } };
    }));
    await savePosts(prepared);
    posts = prepared;
    $("#syncStatus").textContent = "Alterações sincronizadas.";
    render();
    return true;
  } catch (error) {
    alert(error.message || "Não foi possível sincronizar. Tente novamente.");
    return false;
  } finally {
    syncing = false;
  }
}
function filtered() {
  const socialFeed = !ideas && (view === "feed" || view === "tiktok");
  return posts
    .filter(
      (p) =>
        (!socialFeed || p.channel !== CLUB_CHANNEL) &&
        (!ideas || p.status === "Ideia") &&
        matchesPostCategory(p, view === "club" && !ideas ? CLUB_CHANNEL : $("#channel").value) &&
        (!$("#status").value || p.status === $("#status").value) &&
        `${p.title} ${p.notes} ${p.pillar}`
          .toLowerCase()
          .includes($("#search").value.toLowerCase()),
    )
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}
function render() {
  $("#kpisPanel").hidden = !kpis;
  $("#calendarPanel").hidden = kpis || media;
  $("#mediaPanel").hidden = !media;
  $("#new").hidden = kpis || media;
  $("main > .localnote").hidden = kpis || media;
  for (const [id, active] of [
    ["calendarNav", !ideas && !kpis && !media],
    ["ideasNav", ideas && !kpis && !media],
    ["kpisNav", kpis],
    ["mediaNav", media],
  ]) {
    const button = $("#" + id);
    button.classList.toggle("active", active);
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  $("#total").textContent = posts.length;
  $("#approved").textContent = posts.filter(
    (p) => p.status === "Aprovado",
  ).length;
  const club = view === "club" && !ideas;
  const data = filtered();
  $("#viewTitle").textContent = ideas ? "Banco de ideias" : "Calendário editorial";
  $("#viewDescription").textContent = ideas
    ? "Rascunhos para transformar em conteúdo."
    : "Cada post, uma nova conexão.";
  $("#channel").hidden = club;
  $("#new").textContent = club ? "＋ Nova mensagem" : "＋ Novo post";
  for (const [id, active] of [
    ["gridView", view === "grid" && !ideas],
    ["listView", view === "list" || ideas],
    ["feedView", view === "feed" && !ideas],
    ["tiktokView", view === "tiktok" && !ideas],
    ["clubView", club],
  ]) {
    const button = $("#" + id);
    button.classList.toggle("selected", active);
    button.setAttribute("aria-pressed", String(active));
  }
  if (club) {
    $("#calendar").innerHTML = clubChatMarkup(data);
  } else if (view === "tiktok" && !ideas) {
    $("#calendar").innerHTML = tiktokFeedMarkup(data);
  } else if (view === "feed" && !ideas) {
    $("#calendar").innerHTML = feedMarkup(data);
  } else if (view === "list" || ideas) {
    const entries = data.length
      ? data.map((post) => card(post, true)).join("")
      : `<div class="empty">Nenhum post por aqui. Que tal criar uma nova ideia? ✧</div>`;
    $("#calendar").innerHTML = `<div class="list">${entries}</div>`;
  } else {
    let html =
      '<div class="weekdays">' +
      ["SEG", "TER", "QUA", "QUI", "SEX", "SÁB", "DOM"]
        .map((d) => `<span>${d}</span>`)
        .join("") +
      '</div><div class="grid">';
    for (let i = 0; i < 35; i++) {
      const day = i,
        valid = day >= 1 && day <= 31;
      const date = `2026-12-${String(day).padStart(2, "0")}`;
      html += `<div class="day ${valid ? "" : "outside"}" ${valid ? `data-date="${date}" tabindex="0" role="button" aria-label="Adicionar post em ${day} de dezembro"` : ""}><div class="number">${valid ? day : day === 0 ? 30 : day - 31}<span class="mobile-weekday">${valid ? ["SEG", "TER", "QUA", "QUI", "SEX", "SÁB", "DOM"][i % 7] : ""}</span><em>＋</em></div>${
        valid
          ? data
              .filter((p) => p.date === date)
              .map((p) => card(p))
              .join("")
          : ""
      }</div>`;
    }
    $("#calendar").innerHTML = html + "</div>";
  }
}
function openEditor(id, date) {
  editing = id || null;
  const p = id
    ? posts.find((p) => p.id === id)
    : {
        title: "",
        date: date || "2026-12-01",
        time: "18:00",
        channel: view === "club" && !ideas ? CLUB_CHANNEL : "Instagram",
        format: view === "club" && !ideas ? "Mensagem" : "Reels",
        status: "Ideia",
        pillar: "Estilo & identidade",
        notes: "",
      };
  for (const name of [
    "title",
    "date",
    "time",
    "channel",
    "format",
    "status",
    "pillar",
    "notes",
    "cover",
  ])
    $("#form").elements[name].value =
      name === "format" && p.channel === CLUB_CHANNEL ? clubFormat(p) : p[name] || "";
  const isClub = p.channel === CLUB_CHANNEL;
  $("#editor").classList.toggle("club-editor", isClub);
  $("#uploadPost").textContent = isClub ? "＋ Adicionar áudio, foto ou vídeo" : "＋ Adicionar foto ou vídeo";
  $("#postUploadFile").accept = isClub
    ? "audio/*,image/*,video/*,.mp3,.m4a,.wav,.ogg,.heic,.heif"
    : "image/*,video/*,.heic,.heif";
  draftUploadId = p.uploadId || "";
  $("#saveMediaFolder").hidden = !uploaded(p);
  refreshVideoActions(p);
  $("#postUploadStatus").textContent = uploaded(p)
    ? "Mídia anexada: " + uploaded(p).name
    : isClub ? "Adicione um áudio, foto ou vídeo à mensagem." : "Adicione uma foto ou vídeo ao post.";
  updatePostPreview(p);
  setEditorMode(!id);
  $("#delete").hidden = !id;
  $("#editor").showModal();
  $("#editor").scrollTop = 0;
  expandNotes();
}
$("#calendar").onclick = (e) => {
  const message = e.target.closest("[data-club-edit]");
  if (message) {
    openEditor(message.dataset.clubEdit);
    setEditorMode(true);
    expandNotes();
    return;
  }
  const highlight = e.target.closest("[data-highlight]");
  if (highlight) {
    openHighlight(highlight.dataset.highlight);
    return;
  }
  const story = e.target.closest("[data-story]");
  if (story) {
    const storyPosts = filtered()
      .filter((p) => p.format === "Stories")
      .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
    postViewer.open(storyPosts.find(p => p.id === story.dataset.story), storyPosts);
    return;
  }

  const post = e.target.closest("[data-id]");
  if (post) {
    const selected = posts.find(p => p.id === post.dataset.id);
    return selected.channel === CLUB_CHANNEL ? openEditor(selected.id) : postViewer.open(selected);
  }
  const day = e.target.closest("[data-date]");
  if (day) openEditor(null, day.dataset.date);
};
$("#calendar").onkeydown = (e) => {
  if ((e.key === "Enter" || e.key === " ") && e.target.matches("[data-date]")) {
    e.preventDefault();
    openEditor(null, e.target.dataset.date);
  }
};
$("#new").onclick = () => openEditor();
$("#close").onclick = () => $("#editor").close();
$("#form").onsubmit = async (e) => {
  e.preventDefault();
  if (!editEnabled || mediaPending) return;
  const values = Object.fromEntries(new FormData(e.target));
  values.uploadId = draftUploadId;
  values.title = values.title.trim();
  if (!values.title) return;
  values.id = editing || crypto.randomUUID();
  const item = uploaded({ uploadId: draftUploadId });
  values.upload = item && (item.synced || !item.url.startsWith("blob:")) ? { name: item.name, type: item.type } : null;
  const nextPosts = editing
    ? posts.map((post) => post.id === editing ? { ...post, ...values } : post)
    : [...posts, values];
  if (await save(nextPosts)) $("#editor").close();
};
$("#delete").onclick = async () => {
  if (confirm("Excluir este post do planejamento?") &&
      await save(posts.filter((post) => post.id !== editing))) $("#editor").close();
};
for (const id of ["search", "channel", "status"])
  $("#" + id).addEventListener("input", render);
$("#gridView").onclick = () => {
  view = "grid";
  ideas = false;
  render();
};
$("#listView").onclick = () => {
  view = "list";
  ideas = false;
  render();
};
$("#ideasNav").onclick = () => {
  media = false;
  kpis = false;
  ideas = true;
  render();
};
$("#clubView").onclick = () => {
  view = "club";
  ideas = false;
  render();
};
$("#calendarNav").onclick = () => {
  media = false;
  kpis = false;
  ideas = false;
  view = "grid";
  render();
};
$("#kpisNav").onclick = () => {
  media = false;
  kpis = true;
  ideas = false;
  render();
  openMonthlyKpis();
};
$("#export").onclick = () => {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(posts, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "charmy-dezembro-2026.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$("#restoreLocal").onclick = async () => {
  if (!legacyPosts || !confirm("Levar os posts e mídias deste navegador para o calendário compartilhado? Posts com o mesmo ID serão substituídos.")) return;
  const merged = new Map(posts.map(post => [post.id, post]));
  for (const post of legacyPosts) merged.set(post.id, applyArtworkFormat(post));
  if (await save([...merged.values()])) {
    restoredLocal = true;
    $("#restoreLocal").hidden = true;
  }
};
$("#import").onclick = () => $("#importFile").click();
$("#importFile").onchange = async (e) => {
  try {
    const incoming = JSON.parse(await e.target.files[0].text());
    const statuses = ["Ideia", "Em produção", "Aprovado", "Publicado"];
    if (
      !Array.isArray(incoming) ||
      incoming.some(
        (p) =>
          !p ||
          typeof p.title !== "string" ||
          !/^2026-12-(0[1-9]|[12]\d|3[01])$/.test(p.date) ||
          !/^([01]\d|2[0-3]):[0-5]\d$/.test(p.time) ||
          !statuses.includes(p.status) ||
          !["Instagram", "TikTok", "WhatsApp", CLUB_CHANNEL].includes(p.channel) ||
          !["Reels", "Carrossel", "Stories", "Vídeo", "Imagem", "Mensagem", "Áudio", "Enquete"].includes(
            p.format,
          ) ||
          ![
            "Estilo & identidade",
            "Comunidade",
            "Bastidores",
            "Produto",
          ].includes(p.pillar) ||
          typeof p.notes !== "string",
      )
    )
      throw Error();
    if (confirm("Substituir o planejamento atual pelo arquivo?")) {
      await save(incoming.map((p) => {
        const online = p.upload && p.uploadId;
        const local = uploaded(p)?.file;
        return applyArtworkFormat({
          ...p, id: crypto.randomUUID(), uploadId: online || local ? p.uploadId : "",
        });
      }));
    }
  } catch {
    alert(
      "Arquivo inválido. Use um JSON exportado deste calendário de dezembro de 2026.",
    );
  }
  e.target.value = "";
};
// Existing browser records are only changed when the user requests it.
$("#addScripts").onclick = () => {
  const missing = suggestions.filter(
    (script) =>
      !posts.some(
        (post) => post.id === script.id || post.source === script.source,
      ),
  );
  if (!missing.length) {
    alert("Os seis roteiros já estão no planejamento.");
    return;
  }
  if (
    confirm(
      `Adicionar ${missing.length} roteiro(s) do PDF sem remover os posts atuais? As datas e horários são sugestões.`,
    )
  ) {
    void save([...posts, ...missing.map((script) => ({ ...script }))]);
  }
};
render();

$("#mediaNav").onclick = () => {
  media = true;
  kpis = false;
  ideas = false;
  render();
  openMediaLibrary();
};

$("#addNotion").onclick = () => {
  const missing = notionPosts.filter(
    (item) =>
      !posts.some((post) => post.id === item.id || post.source === item.source),
  );
  if (!missing.length)
    return alert("Os posts do Notion já estão no calendário.");
  if (
    confirm(
      `Adicionar ${missing.length} posts do Notion, preservando os posts atuais?`,
    )
  ) {
    void save([...posts, ...missing.map((item) => ({ ...item }))]);
  }
};

function expandNotes() {
  const notes = $("#form").elements.notes;
  notes.style.height = "auto";
  notes.style.height = `${notes.scrollHeight + 2}px`;
}
$("#form").elements.notes.addEventListener("input", expandNotes);
window.addEventListener("resize", () => {
  if ($("#editor").open) expandNotes();
});

function setEditorMode(enabled) {
  editEnabled = enabled;
  $("#briefingDetails").open = enabled;
  $("#editor").classList.toggle("reading", !enabled);
  $("#postPreview").hidden = enabled || !editing;
  $("#modalTitle").textContent = enabled
    ? editing
      ? "Editar post"
      : "Novo post"
    : "Detalhes do post";
  for (const field of $("#form").querySelectorAll(
    "input[name], select[name], textarea[name]",
  )) {
    field.disabled = !enabled;
    let display = field.parentElement.querySelector(".field-value");
    if (!display) {
      display = document.createElement("span");
      display.className = "field-value";
      field.parentElement.append(display);
    }
    display.textContent =
      field.name === "cover"
        ? field.selectedOptions[0]?.textContent || "Sem capa"
        : field.name === "date"
          ? field.value.split("-").reverse().join("/")
          : field.value || "Não informado";
    display.classList.toggle("notes-value", field.name === "notes");
    display.hidden = enabled;
  }
  $("#editPost").hidden = enabled;
  $("#savePost").hidden = !enabled;
  $("#cancelEdit").hidden = !enabled || !editing;
  $("#delete").hidden = !enabled || !editing;
}
$("#editPost").onclick = () => {
  setEditorMode(true);
  expandNotes();
};
$("#cancelEdit").onclick = () => openEditor(editing);

for (const original of Object.keys(mediaPreviews)) {
  const option = document.createElement("option");
  option.value = original;
  option.textContent = original.split("/").pop();
  $("#postCover").append(option);
}
$("#feedView").onclick = () => {
  view = "feed";
  ideas = false;
  render();
};
function updatePostPreview(post) {
  const clubPost = post.channel === CLUB_CHANNEL;
  const preview = $("#postPreview");
  $("#editor").classList.toggle("tiktok-dialog", view === "tiktok");
  $("#editor").classList.remove("tiktok-landscape");
  preview.classList.toggle("tiktok-preview", view === "tiktok");
  preview.classList.remove("native-video-mode");
  $("#nativePlayerButton").textContent = "Usar controles do navegador";
  preview
    .querySelectorAll(".tt-ratio-controls")
    .forEach((element) => element.remove());
  $("#postPreviewImage").querySelector("video, audio")?.pause();
  const image = $("#postPreviewImage");
  image.onclick = null;
  image.replaceChildren();
  const hasCarousel = view !== "tiktok" && mountPostCarousel(image, post);
  const artwork = postArtwork(post);
  const download = $("#postCarouselDownload");
  const proposal = postProposal(post);
  $("#postProductionNote").hidden = !needsProduction(post);
  download.hidden = !artwork && !postMedia(post) && !proposal;
  if (proposal) {
    download.href = proposal.src;
    download.download = `charmy-capa-sugerida-${post.source || post.id}.png`;
    download.textContent = "Baixar capa sugerida";
  }
  if (!artwork && postMedia(post)) {
    download.href = postMedia(post).cover;
    download.download = `charmy-capa-reels-${post.date}.png`;
    download.textContent = "Baixar capa do Reels";
  }
  if (artwork) {
    download.href = artwork.download;
    download.download = artwork.download.split("/").pop();
    download.textContent = artwork.slides.length > 1
      ? "Baixar carrossel completo" : "Baixar arte";
  }
  const url = coverUrl(post);
  if (!hasCarousel && url) {
    const isVideo = isVideoUpload(post);
    const isAudio = uploaded(post)?.type.startsWith("audio/");
    const img = document.createElement(isAudio ? "audio" : isVideo ? "video" : "img");
    if (isAudio) {
      img.controls = true;
      img.preload = "none";
      img.setAttribute("aria-label", post.title);
    } else if (isVideo) {
      img.controls = true;
      img.playsInline = true;
      img.preload = "none";
      if (postMedia(post)) img.poster = imagePreview(postMedia(post).cover);
    }
    img.src = url;
    img.alt = post.title;
    image.append(img);
  } else if (!hasCarousel && !clubPost) {
    const placeholder = document.createElement("div");
    placeholder.className = "feed-placeholder";
    placeholder.textContent = post.title + " · Escolha uma capa em Editar post";
    image.append(placeholder);
  }
  $("#postPreview")
    .querySelectorAll(".tiktok-overlay")
    .forEach((el) => el.remove());
  if (view === "tiktok") mountTiktokPreview(preview, image, post);
  $("#postPreviewCaption").textContent = clubPost
    ? post.notes || ""
    : postCaption(post) || "Legenda ainda não definida. O roteiro completo está disponível abaixo.";
}

$("#tiktokView").onclick = () => {
  view = "tiktok";
  ideas = false;
  render();
};

$("#uploadPost").onclick = () => $("#postUploadFile").click();
$("#postUploadFile").onchange = async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  const status = $("#postUploadStatus");
  if (
    !(($("#form").elements.channel.value === CLUB_CHANNEL) &&
      (file.type.startsWith("audio/") || /\.(mp3|m4a|wav|ogg|aac|opus)$/i.test(file.name))) &&
    !file.type.startsWith("image/") &&
    !file.type.startsWith("video/") &&
    !/\.(heic|heif|mp4|mov|m4v|webm|ogv|avi|mkv)$/i.test(file.name)
  ) {
    status.textContent = "Selecione um arquivo em um dos formatos disponíveis.";
    return;
  }
  mediaPending = true;
  $("#savePost").disabled = true;
  status.textContent = "Enviando mídia…";
  try {
    let previewFile = file;
    if (/\.(heic|heif)$/i.test(file.name)) {
      const converted = await window.heic2any({
        blob: file,
        toType: "image/jpeg",
        quality: 0.9,
      });
      previewFile = new File(
        [Array.isArray(converted) ? converted[0] : converted],
        file.name + ".jpg",
        { type: "image/jpeg" },
      );
    }
    const id = crypto.randomUUID();
    const attachment = await storeUpload(id, previewFile);
    if (!$("#editor").open || !editEnabled) return;
    draftUploadId = id;
    const format = $("#form").elements.format;
    if (attachment.type.startsWith("audio/") && format.value === "Mensagem") format.value = "Áudio";
    const current = editing
      ? { ...posts.find((p) => p.id === editing), uploadId: draftUploadId }
      : {
          title: $("#form").elements.title.value,
          notes: $("#form").elements.notes.value,
          uploadId: id,
        };
    refreshVideoActions(current);
    updatePostPreview(current);
    $("#saveMediaFolder").hidden = false;
    status.textContent =
      "Mídia pronta. Clique em Salvar para sincronizar o post.";
  } catch (error) {
    status.textContent = error.message || "Não foi possível enviar a mídia.";
  } finally {
    mediaPending = false;
    $("#savePost").disabled = false;
    event.target.value = "";
  }
};
$("#saveMediaFolder").onclick = async () => {
  try {
    const item = uploaded({ uploadId: draftUploadId });
    if (item)
      $("#postUploadStatus").textContent = await saveUploadToFolder(item);
  } catch (error) {
    if (error.name !== "AbortError")
      $("#postUploadStatus").textContent =
        "Não foi possível gravar. Verifique a permissão da pasta.";
  }
};
$("#editor").addEventListener("close", () =>
  $("#postPreviewImage").querySelector("video, audio")?.pause(),
);

function refreshVideoActions(post) {
  const hasVideo = isVideoUpload(post);
  $("#convertPostVideo").hidden = !hasVideo;
  $("#nativePlayerButton").hidden = !hasVideo;
}
$("#nativePlayerButton").onclick = () => {
  const video = $("#postPreviewImage").querySelector("video");
  if (!video) return;
  $("#postPreview").classList.toggle("native-video-mode");
  video.controls = $("#postPreview").classList.contains("native-video-mode");
  $("#nativePlayerButton").textContent = video.controls
    ? "Voltar ao player TikTok"
    : "Usar controles do navegador";
};
$("#postPreview").addEventListener("media-playback-error", (event) => {
  $("#postUploadStatus").textContent = event.detail.message;
});
$("#convertPostVideo").onclick = async () => {
  if (videoConversionController) return;
  const item = uploaded({ uploadId: draftUploadId });
  if (!item) return;
  const controller = new AbortController();
  videoConversionController = controller;
  const status = $("#postUploadStatus");
  $("#convertPostVideo").disabled = true;
  $("#uploadPost").disabled = true;
  $("#cancelVideoConversion").hidden = false;
  $("#postPreviewImage").querySelector("video, audio")?.pause();
  try {
    const { convertToMp4 } = await import("./services/video-conversion.js");
    const response = item.file ? null : await fetch(item.url, { signal: controller.signal });
    if (response && !response.ok) throw new Error("Não foi possível baixar o vídeo.");
    const original = item.originalFile || item.file || new File([await response.blob()], item.name, { type: item.type });
    const converted = await convertToMp4(original, {
      signal: controller.signal,
      onProgress: (message) => {
        status.textContent = message;
      },
    });
    if (controller.signal.aborted) return;
    const id = crypto.randomUUID();
    await storeUpload(id, converted, original);
    if (controller.signal.aborted) return;
    const previousId = draftUploadId;
    draftUploadId = id;
    if (editing) {
      const upload = { name: converted.name, type: converted.type };
      if (!await save(posts.map(post => post.id === editing ? { ...post, uploadId: id, upload } : post))) {
        draftUploadId = previousId;
        return;
      }
    }
    const current = editing
      ? posts.find((post) => post.id === editing)
      : {
          title: $("#form").elements.title.value,
          notes: $("#form").elements.notes.value,
          uploadId: draftUploadId,
        };
    render();
    updatePostPreview(current);
    status.textContent =
      "Vídeo convertido para MP4/H.264. O original foi preservado.";
  } catch (error) {
    status.textContent = controller.signal.aborted
      ? "Conversão cancelada. O vídeo original foi preservado."
      : error.message ||
        "Não foi possível converter. Tente pelo computador ou use um MP4/H.264.";
  } finally {
    videoConversionController = null;
    $("#convertPostVideo").disabled = false;
    $("#uploadPost").disabled = false;
    $("#cancelVideoConversion").hidden = true;
  }
};
$("#cancelVideoConversion").onclick = () => videoConversionController?.abort();
$("#editor").addEventListener("close", () =>
  videoConversionController?.abort(),
);

initializeHighlights();

function openArtworkLibraryFromHash() {
  if (window.location?.hash !== "#artes") return;
  $("#mediaNav").click();
  $("#mediaSearch").value = "";
  $("#mediaType").value = "art";
  $("#mediaType").onchange?.();
}
window.addEventListener("hashchange", openArtworkLibraryFromHash);
openArtworkLibraryFromHash();

await refreshCalendar();
window.addEventListener("focus", refreshCalendar);
setInterval(refreshCalendar, 60_000);
