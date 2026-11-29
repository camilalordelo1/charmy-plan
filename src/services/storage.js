import { calendarRequest } from "./shared-calendar.js";

export function loadLegacyPosts(fallback) {
  try {
    const saved = JSON.parse(localStorage.getItem("charmy-dec2026-v1"));
    return Array.isArray(saved) ? saved : fallback;
  } catch {
    return fallback;
  }
}

let revision = 0;

export async function readCalendar() {
  const data = await calendarRequest("load");
  revision = data.revision;
  return data.posts;
}

export async function savePosts(posts) {
  const data = await calendarRequest("save", { posts, revision });
  revision = data.revision;
}
