"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Minus,
  Plus,
  X,
} from "lucide-react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { driverDocuments } from "@/lib/operations/driver-review";
import "./driver-documents.css";

type Uploaded = { kind: string; assetId: string };
const labels: Record<string, string> = driverDocuments;
const title = (doc: Uploaded) =>
  labels[doc.kind] ?? doc.kind.replaceAll("_", " ");

export function DriverDocuments({ documents }: { documents: Uploaded[] }) {
  const [index, setIndex] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const active = index === null ? undefined : documents[index];
  function open(i: number) {
    setIndex(i);
    dialog.current?.showModal();
  }
  return (
    <section className="platform-card">
      <h2>Private application documents</h2>
      {!documents.length && <p>No documents uploaded.</p>}
      <div className="platform-document-grid">
        {documents.map((doc, i) => (
          <button
            key={doc.assetId}
            type="button"
            className="platform-document gap-2"
            aria-haspopup="dialog"
            aria-label={"Preview " + title(doc)}
            onClick={() => open(i)}
          >
            <Eye size={17} aria-hidden="true" />
            {title(doc)}
          </button>
        ))}
      </div>
      <dialog
        className="driver-preview"
        ref={dialog}
        aria-labelledby="driver-preview-title"
        onClose={() => setIndex(null)}
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
      >
        <header>
          <div>
            <small>
              {index !== null && `Document ${index + 1} of ${documents.length}`}
            </small>
            <h2 id="driver-preview-title" aria-live="polite">
              {active && title(active)}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close preview"
            onClick={() => dialog.current?.close()}
          >
            <X size={21} />
          </button>
        </header>
        {active && index !== null && (
          <>
            <DocumentFile key={active.assetId} doc={active} />
            {documents.length > 1 && (
              <footer>
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => setIndex(index - 1)}
                  aria-label="Previous document"
                >
                  <ArrowLeft size={17} />
                  Previous
                </button>
                <button
                  type="button"
                  disabled={index === documents.length - 1}
                  onClick={() => setIndex(index + 1)}
                  aria-label="Next document"
                >
                  Next
                  <ArrowRight size={17} />
                </button>
              </footer>
            )}
          </>
        )}
      </dialog>
    </section>
  );
}

function DocumentFile({ doc }: { doc: Uploaded }) {
  const url = "/api/assets/" + doc.assetId;
  const [image, setImage] = useState("");
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [failed, setFailed] = useState(false);
  const [rendered, setRendered] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let objectUrl = "";
    let task: import("pdfjs-dist").PDFDocumentLoadingTask | undefined;
    async function load() {
      const response = await fetch(url, { cache: "no-store", signal });
      if (!response.ok) throw Error();
      const file = await response.blob();
      if (signal.aborted) return;
      if (file.type === "application/pdf") {
        const [viewer, data] = await Promise.all([
          import("pdfjs-dist/legacy/build/pdf.mjs"),
          file.arrayBuffer(),
        ]);
        if (signal.aborted) return;
        viewer.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
          import.meta.url,
        ).toString();
        task = viewer.getDocument({ data });
        const document = await task.promise;
        if (!signal.aborted) setPdf(document);
      } else if (
        ["image/jpeg", "image/png", "image/webp"].includes(file.type)
      ) {
        objectUrl = URL.createObjectURL(file);
        setImage(objectUrl);
      } else throw Error();
    }
    load().catch(() => {
      if (!signal.aborted) setFailed(true);
    });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      void task?.destroy();
    };
  }, [url]);
  useEffect(() => {
    if (!pdf) return;
    let stopped = false;
    let task: RenderTask | undefined;
    pdf
      .getPage(page)
      .then(async (sheet) => {
        const el = canvas.current;
        if (stopped || !el) return;
        const size = sheet.getViewport({ scale: 1 });
        const viewport = sheet.getViewport({
          scale: Math.min(1800 / size.width, 2600 / size.height),
        });
        el.width = Math.ceil(viewport.width);
        el.height = Math.ceil(viewport.height);
        task = sheet.render({ canvas: el, viewport });
        await task.promise;
        if (!stopped) setRendered(page);
      })
      .catch(() => {
        if (!stopped) setFailed(true);
      });
    return () => {
      stopped = true;
      task?.cancel();
    };
  }, [pdf, page]);
  const ready = !!image || rendered === page;
  return (
    <>
      <div className="preview-tools">
        <button
          type="button"
          aria-label="Zoom out"
          disabled={!ready || zoom <= 1}
          onClick={() => setZoom(zoom - 0.5)}
        >
          <Minus size={18} />
        </button>
        <span>{zoom * 100}%</span>
        <button
          type="button"
          aria-label="Zoom in"
          disabled={!ready || zoom >= 3}
          onClick={() => setZoom(zoom + 0.5)}
        >
          <Plus size={18} />
        </button>
        <a href={url} download aria-label="Download document">
          <Download size={18} /> Download
        </a>
      </div>
      <div className="preview-stage" key={page}>
        {failed ? (
          <p role="alert">
            Preview unavailable. Try downloading the document or reopen the
            preview.
          </p>
        ) : (
          <>
            {!ready && <p role="status">Loading preview…</p>}
            <div style={{ width: zoom * 100 + "%" }} className="preview-sheet">
              {image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={image}
                  alt={title(doc)}
                  onError={() => setFailed(true)}
                />
              )}
              {pdf && (
                <canvas
                  ref={canvas}
                  hidden={!ready}
                  aria-label={title(doc) + ", page " + page}
                />
              )}
            </div>
          </>
        )}
      </div>
      {pdf && pdf.numPages > 1 && !failed && (
        <div className="preview-pages">
          <button
            type="button"
            aria-label="Previous page"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft size={19} />
          </button>
          <span aria-live="polite">
            Page {page} of {pdf.numPages}
          </span>
          <button
            type="button"
            aria-label="Next page"
            disabled={page === pdf.numPages}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight size={19} />
          </button>
        </div>
      )}
    </>
  );
}
