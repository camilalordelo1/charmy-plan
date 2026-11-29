export const SESSION_KEY = "charmy:shared-session";
const endpoint = "https://tpfsercodfsrmtocltfy.supabase.co/functions/v1/charmy-calendar";

export async function calendarRequest(action, fields = {}) {
  const headers = { "Content-Type": "application/json" };
  if (action !== "login") {
    const token = sessionStorage.getItem(SESSION_KEY);
    if (token) headers.Authorization = "Bearer " + token;
  }
  const response = await fetch(endpoint, {
    method: "POST", headers, body: JSON.stringify({ action, ...fields }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && action !== "login") {
      sessionStorage.removeItem(SESSION_KEY);
      location.replace(new URL("./", location.href));
    }
    throw new Error(data?.error || "O calendário está indisponível. Tente novamente.");
  }
  return data;
}
