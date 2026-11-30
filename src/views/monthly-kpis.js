import { calendarRequest } from "../services/shared-calendar.js";

const objectives = [
  {
    title: "Tornar a marca mais competitiva · TikTok",
    goal: "Aumentar em 20% a média de visualizações no TikTok.",
    metrics: [
      ["tt_views", "Visualizações"],
      ["tt_avg_views", "Média de visualizações por vídeo", "decimal"],
      ["tt_reach", "Alcance"],
      ["tt_profile_visits", "Visitas ao perfil"],
      ["tt_new_followers", "Novos seguidores"],
    ],
  },
  {
    title: "Fortalecer o posicionamento e a percepção de valor",
    goal: "Aumentar em 20% a taxa de engajamento por alcance no Instagram.",
    metrics: [
      ["ig_engagement_rate", "Engajamento por alcance (%)", "decimal"],
      ["ig_saves", "Salvamentos"],
      ["ig_shares", "Compartilhamentos"],
      ["ig_comments", "Comentários"],
    ],
  },
  {
    title: "Aumentar vendas e melhorar resultados comerciais",
    goal: "Aumentar em 15% os cliques rastreados e buscar 10% mais pedidos atribuíveis.",
    metrics: [
      ["tracked_clicks", "Cliques rastreados"],
      ["qualified_contacts", "Contatos qualificados"],
      ["completed_orders", "Pedidos concluídos"],
      ["attributed_orders", "Pedidos atribuíveis"],
      ["conversion_rate", "Conversão (%)", "percent"],
    ],
  },
  {
    title: "Tornar a marca mais competitiva · Instagram",
    goal: "Aumentar em 20% os compartilhamentos e salvamentos por 1.000 contas alcançadas no Instagram.",
    metrics: [
      ["ig_shares_per_1000", "Compartilhamentos por 1.000 contas", "decimal"],
      ["ig_saves_per_1000", "Salvamentos por 1.000 contas", "decimal"],
      ["ig_differentiation", "Interações com conteúdos de diferenciação"],
    ],
  },
  {
    title: "Acompanhar mudanças de comportamento do público",
    goal: "Melhorar em 15% a taxa de conclusão dos vídeos do TikTok.",
    metrics: [
      ["tt_retention", "Retenção média (%)", "percent"],
      ["tt_completion", "Conclusão dos vídeos (%)", "percent"],
      ["tt_comments", "Comentários"],
    ],
  },
  {
    title: "Criar possibilidades de crescimento",
    goal: "Executar pelo menos 90% das 30 pautas editoriais planejadas.",
    metrics: [
      ["planned_topics", "Pautas planejadas"],
      ["completed_topics", "Pautas executadas"],
      ["execution_rate", "Taxa de execução (%)", "percent"],
      ["editorial_notes", "Desempenho das linhas editoriais", "text"],
    ],
  },
];

export function monthlyKpis() {
  const form = document.querySelector("#kpiForm");
  const month = document.querySelector("#kpiMonth");
  const status = document.querySelector("#kpiStatus");
  const fields = document.querySelector("#kpiFields");
  const save = document.querySelector("#kpiSave");
  const reload = document.querySelector("#kpiReload");
  const months = new Map();
  let initialized = false;
  let busy = false;

  fields.insertAdjacentHTML("beforeend", objectives.map(({ title, goal, metrics }) => `
    <section class="kpi-objective">
      <h3>${title}</h3>
      <p><strong>Meta de dezembro de 2026</strong><br>${goal}</p>
      <div class="kpi-metrics">${metrics.map(([name, label, type]) => `
        <label>${label}${type === "text"
          ? `<textarea name="${name}" rows="2" maxlength="1500"></textarea>`
          : `<input name="${name}" type="number" min="0" step="${type ? "any" : "1"}"${type === "percent" ? ' max="100"' : ""}>`}
        </label>`).join("")}</div>
    </section>`).join(""));
  const inputs = [...fields.querySelectorAll("input, textarea")];

  function updateControls() {
    const current = months.get(month.value);
    fields.disabled = busy || !current;
    save.disabled = busy || !current?.draft;
    month.disabled = busy;
    reload.disabled = busy || !month.value;
  }

  function fill(current) {
    for (const input of inputs) {
      input.value = (current.draft || current.measurements)[input.name] ?? "";
    }
  }

  async function load(force = false) {
    if (busy) return;
    const selected = month.value;
    const current = months.get(selected);
    if (!selected || !month.checkValidity()) {
      status.textContent = "Selecione um mês válido.";
      updateControls();
      return;
    }
    if (current?.draft && !force) {
      fill(current);
      status.textContent = "Alterações ainda não salvas.";
      updateControls();
      return;
    }
    if (force && current?.draft && !confirm("Descartar as alterações não salvas deste mês e recarregar?")) return;
    busy = true;
    updateControls();
    status.textContent = "Carregando medições…";
    fill(current ?? { measurements: {} });
    try {
      const data = await calendarRequest("kpis_load", { month: selected });
      months.set(selected, data);
      fill(data);
      status.textContent = data.revision ? "Medições salvas para este mês." : "Nenhuma medição registrada para este mês.";
    } catch (error) {
      if (current) fill(current);
      status.textContent = error.message;
    } finally {
      busy = false;
      updateControls();
    }
  }

  month.addEventListener("change", () => void load());
  reload.addEventListener("click", () => void load(true));
  fields.addEventListener("input", () => {
    const current = months.get(month.value);
    current.draft = {};
    for (const input of inputs) {
      if (input.value === "") continue;
      current.draft[input.name] = input.type === "number" ? input.valueAsNumber : input.value;
    }
    status.textContent = "Alterações ainda não salvas.";
    updateControls();
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const current = months.get(month.value);
    if (busy || !current?.draft) return;
    busy = true;
    updateControls();
    status.textContent = "Salvando medições…";
    try {
      const result = await calendarRequest("kpis_save", {
        month: month.value, measurements: current.draft, revision: current.revision,
      });
      current.measurements = current.draft;
      current.revision = result.revision;
      delete current.draft;
      status.textContent = "Medições salvas.";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      busy = false;
      updateControls();
    }
  });

  return () => {
    if (initialized && months.has(month.value)) return;
    initialized = true;
    void load();
  };
}
