import { useRef, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { writtenPaymentDays, type ConvertQuotationInput, type QuotationRecord } from '@app/shared';
import { quotationKeys, quotationsApi } from '@/services/quotations-api';
import { templateKeys, templatesApi } from '@/services/templates-api';

const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const due = (date: string, days: number) =>
  date && Number.isInteger(days) && days >= 0 && days <= 365
    ? new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10)
    : '';

export function ConversionReview({
  q,
  total,
  busy,
  error,
  close,
  submit,
}: {
  q: QuotationRecord;
  total: string;
  busy: boolean;
  error?: string;
  close: () => void;
  submit: (input: ConvertQuotationInput) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const files = useQuery({
    queryKey: quotationKeys.attachments(q.id),
    queryFn: () => quotationsApi.attachments(q.id),
  });
  const templates = useQuery({
    queryKey: templateKeys.list('INVOICE'),
    queryFn: () => templatesApi.list('INVOICE'),
  });
  const [date, setDate] = useState(today);
  const [terms, setTerms] = useState(q.terms ?? '');
  const written = writtenPaymentDays(terms);
  const [period, setPeriod] = useState(String(written ?? q.customerPaymentTermsDays ?? 0));
  const [template, setTemplate] = useState('');
  const [excluded, setExcluded] = useState<string[]>([]);
  const days = period === '' ? NaN : Number(period);
  const deadline = due(date, days);
  const mismatch = written !== undefined && written !== days;
  const address = q.billingAddress;
  const selected = files.data?.filter((f) => !excluded.includes(f.id)).map((f) => f.id);
  return (
    <dialog
      ref={ref}
      aria-labelledby="review-title"
      className="border-0 rounded shadow p-4"
      style={{ width: 'min(620px,94vw)', maxHeight: '90vh' }}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy && selected && deadline && !mismatch)
            submit({
              documentDate: date,
              dueDate: deadline,
              paymentTermsDays: days,
              terms,
              templateId: template ? Number(template) : null,
              attachmentIds: selected,
            });
        }}
      >
        <h2 className="h5" id="review-title">
          Review invoice
        </h2>
        <div className="bg-light rounded p-3 my-3 text-break">
          <strong className="float-end">{total}</strong>Quotation {q.number}
          <br />
          {q.customerSnapshot.name}
          <div className="small text-secondary">
            Billing address ·{' '}
            {address
              ? [address.line1, address.line2, address.city, address.state, address.postalCode]
                  .filter(Boolean)
                  .join(', ') || 'Not provided'
              : 'Not provided'}
          </div>
        </div>
        <fieldset disabled={busy}>
          <div className="row g-2">
            <label className="col-sm-4">
              Invoice date
              <input
                required
                type="date"
                className="form-control"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <label className="col-sm-4">
              Payment days
              <input
                type="number"
                required
                min={0}
                max={365}
                className="form-control"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
              />
            </label>
            <label className="col-sm-4">
              Due date
              <input
                type="date"
                required
                min={date}
                max={due(date, 365)}
                className="form-control"
                disabled={!date}
                value={deadline}
                onChange={(e) =>
                  setPeriod(
                    e.target.value
                      ? String((Date.parse(e.target.value) - Date.parse(date)) / 86400000)
                      : '',
                  )
                }
              />
            </label>
          </div>
          <label className="mt-3 w-100">
            Invoice terms
            <textarea
              className="form-control"
              maxLength={5000}
              value={terms}
              onChange={(e) => setTerms(e.target.value)}
            />
          </label>
          {mismatch && (
            <p role="alert" className="text-danger small">
              Written terms specify {written} days. Update the terms or payment days to match.
            </p>
          )}
          <label className="my-3 w-100">
            Invoice template
            <select
              className="form-select"
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
            >
              <option value="">Company default</option>
              {templates.data
                ?.filter((t) => t.currentVersion !== null)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
            </select>
          </label>
          {templates.isError && <p>Template list unavailable. The company default will be used.</p>}
          <strong>Copy attachments ({selected?.length ?? 0})</strong>
          {files.isError ? (
            <p role="alert">
              Could not load attachments.{' '}
              <button type="button" onClick={() => void files.refetch()}>
                Retry
              </button>
            </p>
          ) : files.isPending ? (
            <p>Loading…</p>
          ) : !files.data.length ? (
            <p>No attachments</p>
          ) : (
            <div style={{ maxHeight: 145, overflowY: 'auto' }}>
              {files.data.map((f) => (
                <label className="d-block text-break" key={f.id}>
                  <input
                    type="checkbox"
                    className="form-check-input me-2"
                    checked={!excluded.includes(f.id)}
                    onChange={(e) =>
                      setExcluded(
                        e.target.checked
                          ? excluded.filter((id) => id !== f.id)
                          : [...excluded, f.id],
                      )
                    }
                  />
                  {f.fileName}
                </label>
              ))}
            </div>
          )}
        </fieldset>
        {error && (
          <p className="text-danger" role="alert">
            {error}
          </p>
        )}
        <div className="d-flex gap-2 justify-content-end mt-4">
          <button
            className="btn btn-outline-secondary"
            type="button"
            disabled={busy}
            onClick={close}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={
              busy || !deadline || mismatch || !selected || files.isError || files.isFetching
            }
            className="btn btn-success"
          >
            {busy ? 'Creating…' : 'Create draft invoice'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
