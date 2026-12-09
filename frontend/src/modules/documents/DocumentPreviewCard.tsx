import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileDown, RefreshCw } from 'lucide-react';
import { ApiError } from '@/services/api-client';

/**
 * The rendered-document pane.
 *
 * The iframe holds the *actual* renderer output — the same HTML Puppeteer turns
 * into the PDF — so nothing here is an approximation of the printed page. It
 * reflects the document as last saved: the totals panel updates as you type, this
 * updates when you save, and the caption says so rather than leaving you to guess.
 */

interface Props {
  /** Query key segment identifying the document being previewed. */
  cacheKey: readonly unknown[];
  fetchHtml: () => Promise<string>;
  enabled: boolean;
  /** Shown instead of the frame when there is nothing to render yet. */
  placeholder: string;
  onDownloadPdf?: () => void;
  downloading?: boolean;
}

const ZOOM_STEPS = [0.5, 0.62, 0.8, 1] as const;

/** A4 width in CSS pixels: 210mm at the CSS reference of 96dpi. */
const A4_WIDTH_PX = (210 / 25.4) * 96;

/** Chosen when zoom is "fit": whatever scale makes the page exactly fill the pane. */
const FIT = 'fit';

export const DocumentPreviewCard = ({
  cacheKey,
  fetchHtml,
  enabled,
  placeholder,
  onDownloadPdf,
  downloading = false,
}: Props) => {
  /*
   * "Fit" is the default because the pane is not always wide enough for even the
   * smallest fixed step: on a phone the card is about 300px against an A4 page of
   * 794px, so 50% still overflows and the old `overflow: hidden` simply clipped
   * the right-hand edge of the document off. Fit is measured, so it is right at
   * every width; the fixed steps stay for reading detail, and the pane pans.
   */
  const [zoomChoice, setZoomChoice] = useState<number | typeof FIT>(FIT);
  const paneRef = useRef<HTMLDivElement | null>(null);
  const [paneWidth, setPaneWidth] = useState(0);

  useEffect(() => {
    const pane = paneRef.current;
    if (!pane) return undefined;

    const measure = () => setPaneWidth(pane.getBoundingClientRect().width);
    measure(); // once up front, so the first paint is already the right scale

    /* ResizeObserver catches the sidebar opening or a column reflowing, not just
       a window resize. It is absent in jsdom and in older browsers, where the
       window listener is a coarser but adequate stand-in. */
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }

    const observer = new ResizeObserver(measure);
    observer.observe(pane);
    return () => observer.disconnect();
  }, []);

  const fitZoom = paneWidth > 0 ? paneWidth / A4_WIDTH_PX : 0.62;
  const zoom = zoomChoice === FIT ? fitZoom : zoomChoice;

  const preview = useQuery({
    queryKey: cacheKey,
    queryFn: fetchHtml,
    enabled,
    staleTime: 0,
    gcTime: 0,
  });

  return (
    <div className="card position-sticky" style={{ top: '4.5rem' }}>
      <div className="card-header form-section__header flex-wrap">
        <span className="form-section__mark" aria-hidden />
        <h2 className="form-section__title">
          Document preview
          {preview.isFetching && (
            <RefreshCw size={12} className="ms-2 text-secondary" aria-hidden />
          )}
        </h2>

        <div className="d-flex align-items-center gap-2">
          <label className="small text-secondary mb-0" htmlFor="preview-zoom">
            Zoom
          </label>
          <select
            id="preview-zoom"
            className="form-select form-select-sm"
            style={{ width: 'auto' }}
            value={zoomChoice}
            onChange={(event) =>
              setZoomChoice(event.target.value === FIT ? FIT : Number(event.target.value))
            }
          >
            <option value={FIT}>Fit ({Math.round(fitZoom * 100)}%)</option>
            {ZOOM_STEPS.map((step) => (
              <option key={step} value={step}>
                {Math.round(step * 100)}%
              </option>
            ))}
          </select>

          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            disabled={!enabled || preview.isFetching}
            onClick={() => void preview.refetch()}
          >
            <RefreshCw size={13} className="me-1" aria-hidden />
            Refresh
          </button>

          {onDownloadPdf && (
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              disabled={!enabled || downloading}
              onClick={onDownloadPdf}
            >
              <FileDown size={13} className="me-1" aria-hidden />
              {downloading ? 'Preparing…' : 'PDF'}
            </button>
          )}
        </div>
      </div>

      <div
        ref={paneRef}
        className="card-body p-0"
        style={{ background: '#f1f3f5', overflowX: 'auto' }}
      >
        {!enabled && <div className="p-5 text-center text-secondary small">{placeholder}</div>}

        {enabled && preview.isError && (
          <div className="p-4 text-center text-secondary small">
            {preview.error instanceof ApiError
              ? preview.error.message
              : 'Could not render the preview.'}
          </div>
        )}

        {enabled && !preview.isError && (
          <div
            style={{
              /* The frame is a true A4 page scaled down; reserve the scaled height
                 and width so the card neither collapses behind the transformed
                 content nor clips it. */
              height: `calc(297mm * ${zoom})`,
              width: A4_WIDTH_PX * zoom,
            }}
          >
            {preview.data ? (
              <iframe
                title="Document preview"
                srcDoc={preview.data}
                sandbox=""
                style={{
                  width: '210mm',
                  height: '297mm',
                  border: 0,
                  background: '#fff',
                  transform: `scale(${zoom})`,
                  transformOrigin: 'top left',
                  display: 'block',
                }}
              />
            ) : (
              <div className="p-5 text-center text-secondary small">Rendering…</div>
            )}
          </div>
        )}
      </div>

      <div className="card-footer bg-white small text-secondary">
        This is the real renderer output, as the document was last saved — the PDF is produced from
        exactly this HTML.
      </div>
    </div>
  );
};
