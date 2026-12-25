// Conferência de Entregas de Caminhão na Obra (Motorista + Recebedor)
// Suporte completo offline-first (localStorage queue) + resumo/comprovante imprimível em PDF.

import { supabase } from "../supabaseClient";
import { todayLocalISODate } from "./format";

export const DELIVERY_QUEUE_KEY = "aponta_truck_deliveries_queue_v1";

export function summarizeDeliveryItems(items = []) {
  const list = Array.isArray(items) ? items : [];
  const totalVolumes = list.length;
  const checkedVolumes = list.filter((i) => i.status === "ok").length;
  const divergenceCount = list.filter((i) => i.status === "falta" || i.status === "avaria").length;
  const status = divergenceCount > 0 ? "divergencia" : "concluido";
  return { totalVolumes, checkedVolumes, divergenceCount, status };
}

export function buildDeliveryRecord(form) {
  const summary = summarizeDeliveryItems(form.items);
  const nowIso = new Date().toISOString();
  const clientRef =
    form.client_ref ||
    `del-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  return {
    client_ref: clientRef,
    delivery_date: form.delivery_date || todayLocalISODate(),
    order_number: String(form.order_number || "").trim(),
    invoice_number: String(form.invoice_number || "").trim() || null,
    vehicle_plate: String(form.vehicle_plate || "").trim().toUpperCase() || null,
    site_name: String(form.site_name || "").trim() || null,
    driver_code: form.driver_code ? String(form.driver_code) : null,
    driver_name: String(form.driver_name || "Motorista").trim(),
    receiver_name: String(form.receiver_name || "").trim(),
    receiver_doc: String(form.receiver_doc || "").trim() || null,
    items: Array.isArray(form.items) ? form.items : [],
    total_volumes: summary.totalVolumes,
    checked_volumes: summary.checkedVolumes,
    divergence_count: summary.divergenceCount,
    status: summary.status,
    notes: String(form.notes || "").trim() || null,
    driver_signature: form.driver_signature || null,
    receiver_signature: form.receiver_signature || null,
    photo_data_url: form.photo_data_url || null,
    delivered_at: form.delivered_at || nowIso,
  };
}

export function readOfflineDeliveryQueue() {
  try {
    const raw = localStorage.getItem(DELIVERY_QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeOfflineDeliveryQueue(list) {
  try {
    localStorage.setItem(DELIVERY_QUEUE_KEY, JSON.stringify(list || []));
  } catch {
    /* storage cheio */
  }
}

export async function saveDeliverySafe(form) {
  const payload = buildDeliveryRecord(form);
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;

  if (!offline) {
    try {
      const { data, error } = await supabase
        .from("truck_deliveries")
        .upsert(payload, { onConflict: "client_ref" })
        .select("*")
        .single();
      if (!error && data) {
        return { data, queued: false, error: null };
      }
      // Se falhar por rede/offline, cai para a fila local
      if (error && !/fetch|network|failed|offline/i.test(String(error.message || ""))) {
        return { data: null, queued: false, error };
      }
    } catch {
      /* cai na fila offline */
    }
  }

  const queue = readOfflineDeliveryQueue();
  const next = [payload, ...queue.filter((q) => q.client_ref !== payload.client_ref)];
  writeOfflineDeliveryQueue(next);
  return { data: { ...payload, id: payload.client_ref, _offline: true }, queued: true, error: null };
}

export async function syncOfflineDeliveries() {
  const queue = readOfflineDeliveryQueue();
  if (queue.length === 0) return { synced: 0, remaining: 0 };

  const remaining = [];
  let synced = 0;

  for (const item of queue) {
    try {
      const { error } = await supabase
        .from("truck_deliveries")
        .upsert(item, { onConflict: "client_ref" });
      if (error) {
        remaining.push(item);
      } else {
        synced += 1;
      }
    } catch {
      remaining.push(item);
    }
  }

  writeOfflineDeliveryQueue(remaining);
  return { synced, remaining: remaining.length };
}

export async function fetchRecentDeliveries(limit = 50) {
  const { data, error } = await supabase
    .from("truck_deliveries")
    .select("*")
    .order("delivered_at", { ascending: false })
    .limit(limit);
  return { data: data || [], error };
}

export function compressPhotoFile(file, maxWidth = 1024, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Falha ao ler imagem."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Imagem inválida."));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function openPrintableReceipt(delivery) {
  if (typeof window === "undefined" || !delivery) return;
  const when = delivery.delivered_at
    ? new Date(delivery.delivered_at).toLocaleString("pt-BR")
    : new Date().toLocaleString("pt-BR");

  const itemsHtml = (delivery.items || [])
    .map(
      (it, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td style="font-family:monospace;font-weight:700">${escapeHtml(it.code)}</td>
        <td>${escapeHtml(it.status === "ok" ? "OK" : it.status === "falta" ? "FALTA" : "AVARIA")}</td>
        <td>${escapeHtml(it.note || "—")}</td>
      </tr>`
    )
    .join("");

  const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Comprovante de Entrega · Pedido ${escapeHtml(delivery.order_number)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #111; margin: 24px; }
    h1 { font-size: 18px; margin: 0 0 4px; }
    .meta { font-size: 12.5px; color: #444; margin-bottom: 16px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; border: 1px solid #ddd; padding: 12px; border-radius: 8px; margin-bottom: 16px; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 18px; font-size: 12.5px; }
    th, td { border: 1px solid #ddd; padding: 7px 9px; text-align: left; }
    th { background: #f5f5f5; }
    .sigs { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 16px; }
    .sig-box { border: 1px solid #ddd; border-radius: 8px; padding: 10px; text-align: center; }
    .sig-box img { max-height: 90px; max-width: 100%; display: block; margin: 0 auto 6px; }
    .photo { margin-top: 16px; }
    .photo img { max-width: 340px; max-height: 260px; border: 1px solid #ddd; border-radius: 8px; }
    @media print { button { display: none; } }
  </style>
</head>
<body>
  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
    <div>
      <h1>Comprovante de Conferência na Obra · Aponta CD</h1>
      <div class="meta">Registrado em ${escapeHtml(when)} · Status: <strong>${delivery.status === "divergencia" ? "COM DIVERGÊNCIA" : "CONFERIDO OK"}</strong></div>
    </div>
    <button onclick="window.print()" style="padding:8px 14px;cursor:pointer;">Imprimir / Salvar PDF</button>
  </div>

  <div class="grid">
    <div><strong>Pedido:</strong> #${escapeHtml(delivery.order_number)}</div>
    <div><strong>NF-e:</strong> ${escapeHtml(delivery.invoice_number || "—")}</div>
    <div><strong>Veículo / Placa:</strong> ${escapeHtml(delivery.vehicle_plate || "—")}</div>
    <div><strong>Obra / Local:</strong> ${escapeHtml(delivery.site_name || "—")}</div>
    <div><strong>Motorista / Conferente:</strong> ${escapeHtml(delivery.driver_name)}</div>
    <div><strong>Recebedor na Obra:</strong> ${escapeHtml(delivery.receiver_name)} ${delivery.receiver_doc ? `(${escapeHtml(delivery.receiver_doc)})` : ""}</div>
  </div>

  <table>
    <thead>
      <tr><th>#</th><th>Código / Volume</th><th>Situação</th><th>Observação</th></tr>
    </thead>
    <tbody>${itemsHtml || '<tr><td colspan="4">Nenhum volume bipado.</td></tr>'}</tbody>
  </table>

  ${delivery.notes ? `<p style="font-size:13px;"><strong>Observações:</strong> ${escapeHtml(delivery.notes)}</p>` : ""}

  <div class="sigs">
    <div class="sig-box">
      ${delivery.driver_signature ? `<img src="${delivery.driver_signature}" alt="Assinatura do motorista" />` : "<div style='height:70px'></div>"}
      <div style="font-size:12px;"><strong>${escapeHtml(delivery.driver_name)}</strong><br/>Motorista / Conferente</div>
    </div>
    <div class="sig-box">
      ${delivery.receiver_signature ? `<img src="${delivery.receiver_signature}" alt="Assinatura do recebedor" />` : "<div style='height:70px'></div>"}
      <div style="font-size:12px;"><strong>${escapeHtml(delivery.receiver_name)}</strong><br/>Responsável pelo Recebimento na Obra</div>
    </div>
  </div>

  ${delivery.photo_data_url ? `<div class="photo"><div style="font-size:12px;margin-bottom:6px;"><strong>Foto do canhoto / entrega</strong></div><img src="${delivery.photo_data_url}" alt="Foto da entrega" /></div>` : ""}
</body>
</html>`;

  const w = window.open("", "_blank", "noopener,noreferrer");
  if (w) {
    w.document.open();
    w.document.write(html);
    w.document.close();
  }
}
