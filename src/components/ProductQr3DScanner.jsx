import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchMapAreas, fetchMapItems, addMapItem, labelForSide } from "../lib/stockMap";
import { classifyHydraulicPart, splitPickingAndSuperStock } from "../lib/product3dCatalog";
import { cameraSupported } from "../lib/scanner";
import { beepOk, beepError } from "../lib/beep";
import { useToast } from "../context/ToastContext";
import CameraScanner from "./scan/CameraScanner";
import Product3DViewer from "./Product3DViewer";
import { StatusBadge, StateBlock } from "./ui/StateBlock";
import {
  IconSearch,
  IconMapPin,
  IconLayers,
  IconPlus,
  IconPackage,
  IconX,
} from "./Icons";

export default function ProductQr3DScanner({ onOpenMap2D, onOpenMap3D }) {
  const { toast } = useToast();
  const inputRef = useRef(null);

  const [areas, setAreas] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [query, setQuery] = useState("");
  const [selectedCode, setSelectedCode] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);

  // Formulário rápido de cadastro de Super Estoque
  const [addingSuper, setAddingSuper] = useState(false);
  const [superAreaId, setSuperAreaId] = useState("");
  const [superSlot, setSuperSlot] = useState("SE-N3");
  const [superQty, setSuperQty] = useState("10");
  const [savingSuper, setSavingSuper] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    const [areasRes, itemsRes] = await Promise.all([fetchMapAreas(), fetchMapItems()]);
    if (areasRes.error || itemsRes.error) {
      setError(areasRes.error?.message || itemsRes.error?.message || "Erro ao carregar estoque.");
    } else {
      setAreas(areasRes.data || []);
      setItems(itemsRes.data || []);
      if (!superAreaId && areasRes.data?.length) {
        setSuperAreaId(String(areasRes.data[0].id));
      }
    }
    setLoading(false);
  }, [superAreaId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const areasById = useMemo(() => {
    const map = {};
    for (const a of areas) map[String(a.id)] = a;
    return map;
  }, [areas]);

  // Agrupa SKUs únicos do estoque para busca instantânea e sugestões rápidas
  const uniqueProducts = useMemo(() => {
    const map = new Map();
    for (const it of items) {
      const code = String(it.product_code || "").trim();
      if (!code) continue;
      if (!map.has(code)) {
        map.set(code, {
          product_code: code,
          product_name: it.product_name || code,
          category: it.category || "",
          rows: [],
        });
      }
      map.get(code).rows.push(it);
    }
    return Array.from(map.values());
  }, [items]);

  const matchedProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return uniqueProducts.slice(0, 8);
    return uniqueProducts
      .filter(
        (p) =>
          p.product_code.toLowerCase().includes(q) ||
          String(p.product_name || "").toLowerCase().includes(q) ||
          String(p.category || "").toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [uniqueProducts, query]);

  const activeProduct = useMemo(() => {
    if (selectedCode) {
      const found = uniqueProducts.find((p) => p.product_code === selectedCode);
      if (found) return found;
    }
    if (matchedProducts.length === 1) return matchedProducts[0];
    return null;
  }, [selectedCode, uniqueProducts, matchedProducts]);

  const activeSpec = useMemo(
    () => (activeProduct ? classifyHydraulicPart(activeProduct) : null),
    [activeProduct]
  );

  const stockSplit = useMemo(
    () => (activeProduct ? splitPickingAndSuperStock(activeProduct.rows, areasById) : null),
    [activeProduct, areasById]
  );

  function handleScanOrSubmit(rawCode) {
    const clean = String(rawCode ?? query).trim();
    if (!clean) return;

    // Suporta QR com JSON (ex: {"sku":"15256"} ou {"code":"15256"}) ou código puro
    let extracted = clean;
    if (clean.startsWith("{")) {
      try {
        const parsed = JSON.parse(clean);
        extracted = String(parsed.sku || parsed.code || parsed.product_code || clean).trim();
      } catch {
        /* mantém texto original */
      }
    }

    setQuery(extracted);
    const exact = uniqueProducts.find(
      (p) => p.product_code.toLowerCase() === extracted.toLowerCase()
    );
    const partial =
      exact ||
      uniqueProducts.find(
        (p) =>
          p.product_code.toLowerCase().includes(extracted.toLowerCase()) ||
          String(p.product_name || "").toLowerCase().includes(extracted.toLowerCase())
      );

    if (partial) {
      beepOk();
      setSelectedCode(partial.product_code);
      setCameraOpen(false);
    } else {
      beepError();
      setSelectedCode("");
      toast({
        tone: "warn",
        title: `Código "${extracted}" não encontrado no mapa`,
        detail: "Verifique o código ou cadastre o endereço em Coletar Endereços.",
      });
    }
  }

  async function handleAddSuperStock(e) {
    e.preventDefault();
    if (!activeProduct || !superAreaId) return;
    setSavingSuper(true);
    try {
      const { error: err } = await addMapItem({
        areaId: Number(superAreaId) || superAreaId,
        side: null,
        productCode: activeProduct.product_code,
        productName: activeProduct.product_name,
        category: activeProduct.category || "Diversos",
        quantity: Number(superQty) || 0,
        slot: superSlot.trim() || "SE-N3",
        note: "Super Estoque",
      });
      if (err) {
        toast({ tone: "danger", title: "Erro ao salvar Super Estoque", detail: err.message });
        return;
      }
      toast({
        tone: "ok",
        title: "Super Estoque registrado",
        detail: `${activeProduct.product_code} · ${superSlot} (+${superQty} un.)`,
      });
      setAddingSuper(false);
      await loadData();
    } finally {
      setSavingSuper(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 1240, margin: "0 auto" }}>
      {/* Cabeçalho enxuto + Barra de Leitura QR / Código */}
      <div className="card" style={{ padding: "18px 20px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>
              Scan QR 3D · Endereçamento &amp; Super Estoque
            </h1>
            <p style={{ margin: "3px 0 0", fontSize: 13, color: "var(--ui-ink-muted)" }}>
              Bipe ou leia o QR Code do produto para visualizar a peça em 3D, o picking e o super estoque.
            </p>
          </div>

          {cameraSupported() && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setCameraOpen((v) => !v)}
            >
              <IconPackage size={15} />
              <span>{cameraOpen ? "Fechar câmera" : "Ler QR / Barras"}</span>
            </button>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleScanOrSubmit(query);
          }}
          style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
        >
          <div style={{ position: "relative", flex: 1, minWidth: 220 }}>
            <span
              style={{
                position: "absolute",
                left: 12,
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--ui-ink-faint)",
                display: "flex",
              }}
            >
              <IconSearch size={16} />
            </span>
            <input
              ref={inputRef}
              type="text"
              className="field"
              style={{ paddingLeft: 38, minHeight: 48, fontFamily: "var(--font-mono)" }}
              placeholder="Bipe o código de barras/QR ou digite SKU / nome (ex.: Tigre, Deca, Estrela)…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary" style={{ minHeight: 48 }}>
            Localizar peça
          </button>

          {(query || selectedCode) && (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ minHeight: 48 }}
              onClick={() => {
                setQuery("");
                setSelectedCode("");
                inputRef.current?.focus();
              }}
              aria-label="Limpar busca"
            >
              <IconX size={16} />
            </button>
          )}
        </form>

        {/* Sugestões rápidas do estoque real */}
        {!loading && matchedProducts.length > 0 && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 12 }}>
            {matchedProducts.slice(0, 6).map((p) => (
              <button
                key={p.product_code}
                type="button"
                className={`quick-filter-btn ${activeProduct?.product_code === p.product_code ? "active" : ""}`}
                onClick={() => {
                  setSelectedCode(p.product_code);
                  setQuery(p.product_code);
                }}
              >
                <span style={{ fontFamily: "var(--font-mono)", fontWeight: 700 }}>{p.product_code}</span>
                {p.product_name && p.product_name !== p.product_code && (
                  <span style={{ opacity: 0.78, marginLeft: 6 }}>
                    {p.product_name.slice(0, 26)}
                    {p.product_name.length > 26 ? "…" : ""}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Câmera QR / Código de Barras */}
      {cameraOpen && (
        <div className="card" style={{ padding: 16 }}>
          <CameraScanner
            onCode={(scanned) => handleScanOrSubmit(scanned)}
            onClose={() => setCameraOpen(false)}
          />
        </div>
      )}

      {loading ? (
        <StateBlock variant="loading" title="Carregando mapa e catálogo do estoque…" />
      ) : error ? (
        <StateBlock variant="error" title="Erro ao consultar estoque" detail={error} actionLabel="Tentar novamente" onAction={loadData} />
      ) : !activeProduct ? (
        <StateBlock
          variant="empty"
          title="Escaneie ou selecione um produto acima"
          detail={
            uniqueProducts.length > 0
              ? `${uniqueProducts.length} produtos indexados no mapa do CD prontos para consulta 3D e super estoque.`
              : "Nenhum produto endereçado ainda. Use Coletar Endereços para cadastrar."
          }
        />
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
          {/* COLUNA ESQUERDA: VISUALIZADOR 3D + ESPECIFICAÇÕES DO FABRICANTE */}
          <div className="card" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
              <div>
                <div className="ed-label-sm">SKU {activeProduct.product_code}</div>
                <h2 style={{ margin: "4px 0 0", fontSize: 18, lineHeight: 1.25 }}>
                  {activeProduct.product_name}
                </h2>
              </div>
              {activeSpec?.brand && (
                <StatusBadge status="in_progress" label={activeSpec.brand.label} />
              )}
            </div>

            {activeSpec && <Product3DViewer spec={activeSpec} sku={activeProduct.product_code} />}

            {/* Especificações técnicas extraídas + link oficial do fabricante */}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", paddingTop: 10, borderTop: "1px solid var(--ui-border)" }}>
              {activeProduct.category && (
                <span className="pui-kbd">{activeProduct.category}</span>
              )}
              {activeSpec?.dimensions?.map((dim) => (
                <span key={dim} className="pui-kbd">{dim}</span>
              ))}
              <a
                href={
                  activeSpec?.brand
                    ? `${activeSpec.brand.searchUrl}${encodeURIComponent(activeProduct.product_name)}`
                    : `https://www.google.com/search?q=${encodeURIComponent(`${activeProduct.product_name} ficha tecnica`)}`
                }
                target="_blank"
                rel="noopener noreferrer"
                className="btn-small"
                style={{ marginLeft: "auto", textDecoration: "none" }}
              >
                Ficha técnica {activeSpec?.brand ? activeSpec.brand.label : "web"} ↗
              </a>
            </div>
          </div>

          {/* COLUNA DIREITA: ENDEREÇAMENTO DE PICKING + SUPER ESTOQUE */}
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* Resumo numérico */}
            <div className="card" style={{ padding: "16px 20px", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
              <div>
                <div className="ed-label-sm">Picking</div>
                <div className="ed-metric-value" style={{ fontSize: 26 }}>{stockSplit?.pickingQty ?? 0}</div>
              </div>
              <div>
                <div className="ed-label-sm">Super Estoque</div>
                <div className="ed-metric-value" style={{ fontSize: 26, color: "var(--ui-accent)" }}>
                  {stockSplit?.superStockQty ?? 0}
                </div>
              </div>
              <div>
                <div className="ed-label-sm">Total no CD</div>
                <div className="ed-metric-value" style={{ fontSize: 26 }}>{stockSplit?.totalQty ?? 0}</div>
              </div>
            </div>

            {/* Endereços de Picking */}
            <div className="card" style={{ padding: 20 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                <span className="ed-label-sm">Endereçamento de Picking ({stockSplit?.picking.length || 0})</span>
                <StatusBadge status="done" label="Separação" />
              </div>

              {stockSplit?.picking.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13, color: "var(--ui-ink-muted)" }}>
                  Sem endereço de picking no térreo — verifique o Super Estoque abaixo.
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {stockSplit.picking.map((loc) => (
                    <div
                      key={loc.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 10,
                        flexWrap: "wrap",
                        padding: "12px 14px",
                        borderRadius: 10,
                        background: "var(--ui-surface-subtle)",
                        border: "1px solid var(--ui-border)",
                      }}
                    >
                      <div>
                        <div style={{ fontFamily: "var(--font-mono)", fontSize: 18, fontWeight: 700 }}>
                          {loc.displayAddress}
                        </div>
                        <div style={{ fontSize: 12, color: "var(--ui-ink-muted)", marginTop: 2 }}>
                          {loc.area?.label || "Área"} · {labelForSide(loc.side)} ·{" "}
                          <strong className="tabular-nums">{loc.quantity || 0} un.</strong>
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 6 }}>
                        {onOpenMap2D && loc.area_id && (
                          <button type="button" className="btn-small" onClick={() => onOpenMap2D(loc.area_id)}>
                            <IconMapPin size={13} /> Mapa 2D
                          </button>
                        )}
                        {onOpenMap3D && loc.area_id && (
                          <button type="button" className="btn-small" onClick={() => onOpenMap3D(loc.area_id)}>
                            <IconLayers size={13} /> Mapa 3D
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Super Estoque (Reserva / Pulmão) */}
            <div className="card" style={{ padding: 20 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 12 }}>
                <span className="ed-label-sm">Super Estoque / Reserva ({stockSplit?.superStock.length || 0})</span>
                <button
                  type="button"
                  className="btn-small"
                  onClick={() => setAddingSuper((v) => !v)}
                >
                  <IconPlus size={13} /> {addingSuper ? "Fechar" : "Adicionar Super Estoque"}
                </button>
              </div>

              {addingSuper && (
                <form
                  onSubmit={handleAddSuperStock}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))",
                    gap: 8,
                    padding: 12,
                    marginBottom: 12,
                    borderRadius: 10,
                    background: "var(--ui-surface-subtle)",
                    border: "1px solid var(--ui-border)",
                  }}
                >
                  <select
                    className="field"
                    value={superAreaId}
                    onChange={(e) => setSuperAreaId(e.target.value)}
                    aria-label="Área do Super Estoque"
                    required
                  >
                    {areas.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.code} ({a.floor || "terreo"})
                      </option>
                    ))}
                  </select>
                  <input
                    className="field"
                    value={superSlot}
                    onChange={(e) => setSuperSlot(e.target.value)}
                    placeholder="Posição (ex: SE-N3)"
                    required
                  />
                  <input
                    type="number"
                    min="0"
                    className="field"
                    value={superQty}
                    onChange={(e) => setSuperQty(e.target.value)}
                    placeholder="Qtd"
                    required
                  />
                  <button type="submit" className="btn btn-primary btn-sm" disabled={savingSuper}>
                    {savingSuper ? "Salvando…" : "Salvar"}
                  </button>
                </form>
              )}

              {stockSplit?.superStock.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13, color: "var(--ui-ink-muted)" }}>
                  Nenhuma posição de Super Estoque (pulmão/nível superior) cadastrada para este SKU.
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {stockSplit.superStock.map((loc) => (
                    <div
                      key={loc.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 10,
                        flexWrap: "wrap",
                        padding: "12px 14px",
                        borderRadius: 10,
                        background: "var(--ui-surface-subtle)",
                        border: "1px solid var(--ui-border)",
                      }}
                    >
                      <div>
                        <div style={{ fontFamily: "var(--font-mono)", fontSize: 17, fontWeight: 700 }}>
                          {loc.displayAddress}
                        </div>
                        <div style={{ fontSize: 12, color: "var(--ui-ink-muted)", marginTop: 2 }}>
                          {loc.area?.floor || "Superior"} · {loc.note || "Super Estoque"} ·{" "}
                          <strong className="tabular-nums">{loc.quantity || 0} un.</strong>
                        </div>
                      </div>
                      {onOpenMap3D && loc.area_id && (
                        <button type="button" className="btn-small" onClick={() => onOpenMap3D(loc.area_id)}>
                          <IconLayers size={13} /> Ver no 3D
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
