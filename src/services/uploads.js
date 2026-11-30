import { calendarRequest } from "./shared-calendar.js";
import { postMedia } from "../data/post-media.js";
const items = new Map();
let db;
function database() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("charmy-media", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("uploads", { keyPath: "id" });
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      db = request.result;
      resolve(db);
    };
  });
}
export async function loadUploads() {
  try {
    await database();
    const rows = await new Promise((resolve, reject) => {
      const request = db.transaction("uploads").objectStore("uploads").getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    for (const item of rows)
      items.set(item.id, { ...item, url: URL.createObjectURL(item.file) });
  } catch {}
}
export function uploaded(post) {
  return items.get(post.uploadId);
}
export async function registerSyncedUploads(posts) {
  const records = posts.filter(post => post.uploadId && post.upload?.name && post.upload?.type);
  if (!records.length) return;
  const urls = await calendarRequest("media", { ids: [...new Set(records.map(post => post.uploadId))] });
  const byId = new Map(urls.map(item => [item.path, item.signedUrl]));
  for (const { uploadId, upload } of records) {
    const url = byId.get(uploadId);
    if (!url) continue;
    const previous = items.get(uploadId);
    if (previous?.url.startsWith("blob:")) URL.revokeObjectURL(previous.url);
    items.set(uploadId, { ...previous, ...upload, id: uploadId, url, synced: true });
  }
}
export async function storeUpload(id, file, originalFile = file) {
  const existing = items.get(id);
  if (existing?.synced) return existing;
  const extension = file.name.split(".").pop().toLowerCase();
  const audioType = { mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav",
    ogg: "audio/ogg", aac: "audio/aac", opus: "audio/ogg" }[extension];
  const type = audioType || file.type || (extension === "mov" ? "video/quicktime" : "");
  const { url } = await calendarRequest("upload", { id, type, size: file.size });
  const response = await fetch(url, { method: "PUT", headers: { "Content-Type": type, "x-upsert": "false" }, body: file });
  if (!response.ok) throw new Error("Não foi possível enviar a mídia. Tente novamente.");
  const item = { id, file, name: file.name, type, url: URL.createObjectURL(file), originalFile, synced: true };
  if (existing?.url.startsWith("blob:")) URL.revokeObjectURL(existing.url);
  items.set(id, item);
  return item;
}
export async function saveUploadToFolder(item) {
  if (!item.file || !window.showDirectoryPicker) {
    const a = document.createElement("a");
    a.href = item.url;
    a.download = item.name;
    a.click();
    return "Arquivo baixado. Mova-o para a pasta img do projeto.";
  }
  const directory = await window.showDirectoryPicker({
    id: "charmy-img",
    mode: "readwrite",
  });
  try {
    await directory.getFileHandle(item.name);
    if (!confirm("Já existe um arquivo com esse nome. Deseja substituí-lo?"))
      return "Gravação cancelada; o arquivo existente foi preservado.";
  } catch (error) {
    if (error.name !== "NotFoundError") throw error;
  }
  const handle = await directory.getFileHandle(item.name, { create: true });
  const stream = await handle.createWritable();
  await stream.write(item.file);
  await stream.close();
  return "Arquivo salvo na pasta escolhida. Faça commit e push para enviá-lo ao GitHub.";
}

export function isVideoUpload(post) {
  const item = uploaded(post);
  return item ? Boolean(
    item &&
      (item.type?.startsWith("video/") ||
        /\.(mp4|mov|m4v|webm|ogv|avi|mkv)$/i.test(item.name)),
  ) : Boolean(postMedia(post));
}
