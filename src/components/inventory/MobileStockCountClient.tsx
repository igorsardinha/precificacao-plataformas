"use client";

import type { Html5Qrcode } from "html5-qrcode";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Flashlight,
  FlashlightOff,
  Loader2,
  Minus,
  Package,
  Plus,
  ScanBarcode,
  Smartphone,
  Trash2,
  Warehouse,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import {
  isMobileUserAgent,
  type StockCountItemDTO,
  type StockCountStatus,
} from "@/lib/stock-count";

type InitialPageState =
  | "open"
  | "finished"
  | "applied"
  | "cancelled"
  | "expired"
  | "invalid"
  | "disabled";

interface MobileSessionSummary {
  id: number;
  title: string;
  warehouseName: string;
  status: StockCountStatus;
  expiresAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

interface MobileStockCountClientProps {
  token: string;
  serverIsMobile: boolean;
  companyName: string;
  primaryColor: string;
  initialState: InitialPageState;
  initialSession: MobileSessionSummary | null;
  initialItems: StockCountItemDTO[];
}

function subscribeResize(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("resize", callback);
  return () => window.removeEventListener("resize", callback);
}

function playBeep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 1046;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.09);
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 180);
  } catch {
    // Áudio bloqueado no navegador
  }
}

function vibrateDevice(ms = 65) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // Ignora se indisponível
  }
}

export function MobileStockCountClient({
  token,
  serverIsMobile,
  companyName,
  primaryColor,
  initialState,
  initialSession,
  initialItems,
}: MobileStockCountClientProps) {
  const isMobileAllowed = useSyncExternalStore(
    subscribeResize,
    () =>
      serverIsMobile ||
      isMobileUserAgent(navigator.userAgent) ||
      (window.innerWidth <= 1024 && navigator.maxTouchPoints > 0),
    () => serverIsMobile
  );

  const [pageState, setPageState] = useState<InitialPageState>(initialState);
  const [items, setItems] = useState<StockCountItemDTO[]>(initialItems);
  const [scanningActive, setScanningActive] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanMode, setScanMode] = useState<"auto" | "ask">("auto");
  const [manualCode, setManualCode] = useState("");
  const [busyScan, setBusyScan] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  // Modal de quantidade (modo "Informar Qtd")
  const [askCode, setAskCode] = useState<string | null>(null);
  const [askQtyInput, setAskQtyInput] = useState("1");

  // Confirmação de finalizar
  const [confirmFinishOpen, setConfirmFinishOpen] = useState(false);
  const [finishing, setFinishing] = useState(false);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScannedRef = useRef<{ code: string; at: number }>({
    code: "",
    at: 0,
  });
  const scanModeRef = useRef(scanMode);
  const askCodeRef = useRef(askCode);
  const busyScanRef = useRef(busyScan);

  useEffect(() => {
    scanModeRef.current = scanMode;
  }, [scanMode]);
  useEffect(() => {
    askCodeRef.current = askCode;
  }, [askCode]);
  useEffect(() => {
    busyScanRef.current = busyScan;
  }, [busyScan]);

  const stopCamera = useCallback(async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    setCameraReady(false);
    setTorchOn(false);
    setTorchSupported(false);
    if (!instance) return;
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
      instance.clear();
    } catch {
      // Ignora erro ao encerrar câmera já parada
    }
  }, []);

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, [stopCamera]);

  const submitScan = useCallback(
    async (rawCode: string, delta: number) => {
      const code = rawCode.trim();
      if (!code) return;

      setBusyScan(true);
      try {
        const response = await fetch(`/api/mobile/stock-count/${token}/items`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "scan", code, delta }),
        });
        const data = await response.json();

        if (!response.ok) {
          vibrateDevice(160);
          setFeedback({
            type: "error",
            text: data.error ?? `Código "${code}" não encontrado.`,
          });
          if (response.status === 410) {
            await stopCamera();
            setPageState("expired");
          }
          return;
        }

        playBeep();
        vibrateDevice(65);
        setItems(data.items as StockCountItemDTO[]);
        setFeedback({
          type: "ok",
          text: `${data.matchedProduct.sku} (+${delta}) — Total: ${data.item.countedQuantity} un.`,
        });
      } catch {
        setFeedback({
          type: "error",
          text: "Sem conexão ao registrar leitura. Tente novamente.",
        });
      } finally {
        setBusyScan(false);
      }
    },
    [stopCamera, token]
  );

  const handleDecodedCode = useCallback(
    (decodedText: string) => {
      const code = decodedText.trim();
      if (!code || busyScanRef.current || askCodeRef.current !== null) return;

      const now = Date.now();
      if (
        lastScannedRef.current.code === code &&
        now - lastScannedRef.current.at < 1600
      ) {
        return;
      }
      lastScannedRef.current = { code, at: now };

      if (scanModeRef.current === "ask") {
        playBeep();
        vibrateDevice(55);
        setAskQtyInput("1");
        setAskCode(code);
        return;
      }

      void submitScan(code, 1);
    },
    [submitScan]
  );

  const startCamera = useCallback(async () => {
    setCameraError(null);
    try {
      const { Html5Qrcode: Html5QrcodeLib, Html5QrcodeSupportedFormats } =
        await import("html5-qrcode");

      await stopCamera();

      const containerEl = document.getElementById("mobile-barcode-reader");
      if (!containerEl) return;

      const instance = new Html5QrcodeLib("mobile-barcode-reader", {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.ITF,
          Html5QrcodeSupportedFormats.QR_CODE,
        ],
        verbose: false,
      });

      scannerRef.current = instance;

      await instance.start(
        { facingMode: "environment" },
        {
          fps: 10,
          qrbox: { width: 250, height: 140 },
          aspectRatio: 1.4,
        },
        (decodedText) => {
          handleDecodedCode(decodedText);
        },
        () => {
          // Ignora frames sem código legível
        }
      );

      setCameraReady(true);

      try {
        const capabilities = instance.getRunningTrackCapabilities() as {
          torch?: boolean;
        };
        setTorchSupported(Boolean(capabilities?.torch));
      } catch {
        setTorchSupported(false);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.toLowerCase().includes("permission") || msg.toLowerCase().includes("denied")) {
        setCameraError(
          "Permissão de câmera negada. Libere a câmera no navegador ou digite o código EAN/SKU abaixo."
        );
      } else {
        setCameraError(
          "Não foi possível abrir a câmera traseira. Verifique as permissões ou use a digitação manual abaixo."
        );
      }
      setCameraReady(false);
    }
  }, [handleDecodedCode, stopCamera]);

  async function handleStartCounting() {
    setScanningActive(true);
    setFeedback(null);
    fetch(`/api/mobile/stock-count/${token}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "start" }),
    }).catch(() => {});

    // Aguarda renderização do container do viewfinder
    setTimeout(() => {
      void startCamera();
    }, 80);
  }

  async function handleToggleTorch() {
    const instance = scannerRef.current;
    if (!instance || !torchSupported) return;
    try {
      const next = !torchOn;
      await instance.applyVideoConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      // Lanterna não suportada neste aparelho
    }
  }

  async function handleManualSubmit(e: FormEvent) {
    e.preventDefault();
    const code = manualCode.trim();
    if (!code) return;
    setManualCode("");
    if (scanMode === "ask") {
      setAskQtyInput("1");
      setAskCode(code);
      return;
    }
    await submitScan(code, 1);
  }

  async function handleAskSubmit(e: FormEvent) {
    e.preventDefault();
    if (!askCode) return;
    const qty = Math.max(1, Math.floor(Number(askQtyInput) || 1));
    const code = askCode;
    setAskCode(null);
    await submitScan(code, qty);
  }

  async function handleSetQuantity(productId: number, nextQty: number) {
    const safeQty = Math.max(0, Math.floor(nextQty));
    setItems((prev) =>
      safeQty === 0
        ? prev.filter((item) => item.productId !== productId)
        : prev.map((item) =>
            item.productId === productId
              ? { ...item, countedQuantity: safeQty }
              : item
          )
    );

    try {
      const response = await fetch(`/api/mobile/stock-count/${token}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set_quantity",
          productId,
          quantity: safeQty,
        }),
      });
      if (response.ok) {
        const data = await response.json();
        setItems(data.items as StockCountItemDTO[]);
      }
    } catch {
      // Mantém atualização otimista
    }
  }

  async function handleRemoveItem(productId: number) {
    setItems((prev) => prev.filter((item) => item.productId !== productId));
    try {
      const response = await fetch(`/api/mobile/stock-count/${token}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "remove", productId }),
      });
      if (response.ok) {
        const data = await response.json();
        setItems(data.items as StockCountItemDTO[]);
      }
    } catch {
      // Mantém atualização otimista
    }
  }

  async function handleFinishCount() {
    setFinishing(true);
    setFeedback(null);
    try {
      await stopCamera();
      const response = await fetch(`/api/mobile/stock-count/${token}/finish`, {
        method: "POST",
      });
      const data = await response.json();
      if (!response.ok) {
        setFeedback({
          type: "error",
          text: data.error ?? "Não foi possível finalizar a contagem.",
        });
        setConfirmFinishOpen(false);
        return;
      }
      setConfirmFinishOpen(false);
      setPageState("finished");
    } catch {
      setFeedback({
        type: "error",
        text: "Erro de conexão ao finalizar contagem. Tente novamente.",
      });
    } finally {
      setFinishing(false);
    }
  }

  const totalSkus = items.length;
  const totalUnits = items.reduce((sum, item) => sum + item.countedQuantity, 0);

  // Bloqueio Desktop: recurso exclusivo mobile
  if (!isMobileAllowed) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <Smartphone className="h-8 w-8" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900">
            Disponível somente no celular
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            A contagem de estoque por câmera foi projetada exclusivamente para
            smartphones. Escaneie o QR Code exibido no sistema web usando a
            câmera do seu celular.
          </p>
        </div>
      </main>
    );
  }

  // Estados inválidos / encerrados / desativados
  if (
    pageState === "invalid" ||
    pageState === "expired" ||
    pageState === "cancelled" ||
    pageState === "disabled"
  ) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <AlertTriangle className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-slate-900">
            {pageState === "invalid"
              ? "QR Code inválido"
              : pageState === "expired"
                ? "QR Code expirado"
                : pageState === "cancelled"
                  ? "Contagem cancelada"
                  : "Estoque desativado"}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {pageState === "invalid"
              ? "Não encontramos uma contagem válida para este link."
              : pageState === "expired"
                ? "O prazo de validade deste QR Code expirou. Gere um novo no sistema web em Estoque."
                : pageState === "cancelled"
                  ? "Esta sessão foi cancelada pelo operador no sistema web."
                  : "A Gestão de Estoque está desativada nos Parâmetros do sistema."}
          </p>
        </div>
      </main>
    );
  }

  // Tela de contagem finalizada / já aplicada
  if (pageState === "finished" || pageState === "applied") {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-emerald-50/40 p-6">
        <div className="w-full max-w-sm rounded-3xl border border-emerald-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900">
            {pageState === "applied"
              ? "Balanço já aplicado!"
              : "Contagem finalizada!"}
          </h1>
          <p className="mt-1 text-xs font-medium text-slate-500">
            {initialSession?.title} • {initialSession?.warehouseName}
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3 rounded-2xl bg-slate-50 p-4">
            <div>
              <p className="text-[11px] font-medium text-slate-500">
                SKUs bipados
              </p>
              <p className="text-2xl font-bold tabular-nums text-slate-900">
                {totalSkus}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">
                Unidades
              </p>
              <p className="text-2xl font-bold tabular-nums text-emerald-700">
                {totalUnits}
              </p>
            </div>
          </div>

          <p className="mt-5 text-sm leading-relaxed text-slate-600">
            {pageState === "applied"
              ? "Os saldos já foram conciliados no sistema web."
              : "Volte ao sistema web na tela de Estoque e clique em Recuperar contagem realizada para conferir e aplicar o balanço."}
          </p>
        </div>
      </main>
    );
  }

  // Tela inicial ultra limpa antes de abrir a câmera
  if (!scanningActive) {
    return (
      <main className="flex min-h-dvh flex-col bg-white">
        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-900">
              {companyName}
            </p>
            <p className="flex items-center gap-1 text-xs text-slate-500">
              <Warehouse className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="truncate">{initialSession?.warehouseName}</span>
            </p>
          </div>
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800">
            Balanço
          </span>
        </header>

        <section className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
          <div
            className="flex h-20 w-20 items-center justify-center rounded-3xl text-white shadow-md"
            style={{ backgroundColor: primaryColor }}
          >
            <ScanBarcode className="h-10 w-10" aria-hidden="true" />
          </div>

          <h1 className="mt-6 text-2xl font-bold tracking-tight text-slate-900">
            {initialSession?.title ?? "Contagem de Estoque"}
          </h1>
          <p className="mt-2 max-w-xs text-sm text-slate-500">
            Toque abaixo para abrir a câmera e escanear o código de barras (EAN
            ou SKU) de cada produto.
          </p>

          {items.length > 0 ? (
            <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3.5 py-1.5 text-xs font-semibold text-indigo-700">
              <Package className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Retomar contagem ({totalSkus} SKU(s) • {totalUnits} un.)
              </span>
            </div>
          ) : null}

          <button
            type="button"
            onClick={handleStartCounting}
            style={{ backgroundColor: primaryColor }}
            className="mt-8 inline-flex min-h-14 w-full max-w-xs items-center justify-center gap-2.5 rounded-2xl px-6 text-base font-bold text-white shadow-lg transition active:scale-[0.98]"
          >
            <Camera className="h-5 w-5" aria-hidden="true" />
            <span>Iniciar contagem</span>
          </button>
        </section>
      </main>
    );
  }

  // Tela ativa de câmera + lista de bipados
  return (
    <div className="flex min-h-dvh flex-col bg-slate-50 pb-24">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-bold text-slate-900">
            {initialSession?.title}
          </p>
          <p className="truncate text-[11px] text-slate-500">
            {initialSession?.warehouseName}
          </p>
        </div>

        <div className="flex items-center gap-1.5 rounded-full bg-slate-100 p-0.5 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => setScanMode("auto")}
            className={`rounded-full px-2.5 py-1 transition ${
              scanMode === "auto"
                ? "bg-white text-indigo-700 shadow-xs"
                : "text-slate-600"
            }`}
          >
            +1 Auto
          </button>
          <button
            type="button"
            onClick={() => setScanMode("ask")}
            className={`rounded-full px-2.5 py-1 transition ${
              scanMode === "ask"
                ? "bg-white text-indigo-700 shadow-xs"
                : "text-slate-600"
            }`}
          >
            Informar Qtd
          </button>
        </div>
      </header>

      {/* Visor da câmera */}
      <div className="relative bg-slate-950">
        <div id="mobile-barcode-reader" className="w-full overflow-hidden" />

        {torchSupported ? (
          <button
            type="button"
            onClick={handleToggleTorch}
            aria-label={torchOn ? "Desligar lanterna" : "Ligar lanterna"}
            className="absolute top-3 right-3 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur"
          >
            {torchOn ? (
              <FlashlightOff className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Flashlight className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        ) : null}

        {!cameraReady && !cameraError ? (
          <div className="flex h-48 items-center justify-center gap-2 text-xs font-medium text-white/80">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Abrindo câmera...</span>
          </div>
        ) : null}

        {cameraError ? (
          <div className="px-5 py-6 text-center text-xs text-amber-200">
            <p>{cameraError}</p>
            <button
              type="button"
              onClick={() => void startCamera()}
              className="mt-3 rounded-xl bg-white/15 px-4 py-2 text-xs font-semibold text-white"
            >
              Tentar abrir câmera novamente
            </button>
          </div>
        ) : (
          <div className="bg-slate-900/90 px-4 py-2 text-center text-[11px] font-medium text-white/90">
            Aponte a câmera para o código de barras do produto
          </div>
        )}
      </div>

      {/* Entrada manual */}
      <form
        onSubmit={handleManualSubmit}
        className="flex items-center gap-2 border-b border-slate-200 bg-white p-3"
      >
        <input
          type="text"
          value={manualCode}
          onChange={(e) => setManualCode(e.target.value)}
          placeholder="Ou digite o código EAN / SKU..."
          className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
        />
        <button
          type="submit"
          disabled={!manualCode.trim() || busyScan}
          style={{ backgroundColor: primaryColor }}
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl px-4 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busyScan ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            "Add"
          )}
        </button>
      </form>

      {/* Feedback rápido */}
      {feedback ? (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`mx-3 mt-3 flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold ${
            feedback.type === "ok"
              ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Fechar aviso"
            className="opacity-70"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Lista de produtos bipados */}
      <div className="flex-1 space-y-2 p-3">
        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <ScanBarcode
              className="mx-auto h-7 w-7 text-slate-300"
              aria-hidden="true"
            />
            <p className="mt-2 text-xs font-medium text-slate-500">
              Nenhum produto escaneado ainda.
            </p>
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.productId}
              className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
            >
              <div className="min-w-0 flex-1">
                <p className="font-mono text-xs font-bold text-indigo-700">
                  {item.sku}
                </p>
                <p className="truncate text-sm font-medium text-slate-900">
                  {item.name}
                </p>
                {item.ean ? (
                  <p className="font-mono text-[10px] text-slate-400">
                    EAN: {item.ean}
                  </p>
                ) : null}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Diminuir quantidade"
                  onClick={() =>
                    void handleSetQuantity(
                      item.productId,
                      item.countedQuantity - 1
                    )
                  }
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 active:bg-slate-200"
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </button>
                <span className="min-w-8 text-center text-base font-bold tabular-nums text-slate-900">
                  {item.countedQuantity}
                </span>
                <button
                  type="button"
                  aria-label="Aumentar quantidade"
                  onClick={() =>
                    void handleSetQuantity(
                      item.productId,
                      item.countedQuantity + 1
                    )
                  }
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 active:bg-slate-200"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Remover item"
                  onClick={() => void handleRemoveItem(item.productId)}
                  className="ml-0.5 inline-flex h-9 w-9 items-center justify-center rounded-xl text-rose-500 active:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Barra fixa inferior: Finalizar contagem */}
      {items.length > 0 ? (
        <div className="fixed right-0 bottom-0 left-0 z-20 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
          <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium text-slate-500">Contado</p>
              <p className="text-sm font-bold tabular-nums text-slate-900">
                {totalSkus} SKU(s) • {totalUnits} un.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConfirmFinishOpen(true)}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 text-sm font-bold text-white shadow-sm transition active:scale-[0.98]"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>Finalizar contagem</span>
            </button>
          </div>
        </div>
      ) : null}

      {/* Modal: Informar quantidade (modo ask) */}
      {askCode ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 p-4 sm:items-center">
          <form
            onSubmit={handleAskSubmit}
            className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl"
          >
            <h2 className="text-base font-bold text-slate-900">
              Quantidade contada
            </h2>
            <p className="mt-1 font-mono text-xs text-indigo-700">
              Código: {askCode}
            </p>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={100000}
              step={1}
              autoFocus
              value={askQtyInput}
              onChange={(e) => setAskQtyInput(e.target.value)}
              className="mt-4 h-14 w-full rounded-2xl border border-slate-300 px-4 text-center text-2xl font-bold tabular-nums text-slate-900"
            />
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setAskCode(null)}
                className="min-h-12 rounded-2xl border border-slate-200 text-sm font-semibold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                style={{ backgroundColor: primaryColor }}
                className="min-h-12 rounded-2xl text-sm font-bold text-white"
              >
                Adicionar
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Modal: Confirmar finalização */}
      {confirmFinishOpen ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 p-4 sm:items-center">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">
              Finalizar contagem?
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Você contou <strong>{totalSkus} SKU(s)</strong> ({totalUnits}{" "}
              unidades). Após finalizar, a contagem ficará disponível no sistema
              web para conferência e balanço.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={finishing}
                onClick={() => setConfirmFinishOpen(false)}
                className="min-h-12 rounded-2xl border border-slate-200 text-sm font-semibold text-slate-700"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={finishing}
                onClick={() => void handleFinishCount()}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-sm font-bold text-white disabled:opacity-60"
              >
                {finishing ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : null}
                <span>Finalizar</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
