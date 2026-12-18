import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Eye, FileText, Paperclip, Trash2, Upload } from 'lucide-react';
import { PERMISSIONS, type DocumentAttachmentRecord, type Permission } from '@app/shared';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/app/AuthProvider';
import { ApiError } from '@/services/api-client';
import { formatDateTime, saveBlob } from '@/utils/format';

export interface AttachmentsApi {
  attachments: (id: string) => Promise<DocumentAttachmentRecord[]>;
  attachmentZip: (id: string) => Promise<Blob>;
  attachmentText: (id: string, fileId: string) => Promise<{ text: string }>;
  uploadAttachment: (id: string, file: File) => Promise<DocumentAttachmentRecord>;
  deleteAttachment: (id: string, fileId: string) => Promise<unknown>;
  downloadAttachment: (
    id: string,
    fileId: string,
  ) => Promise<{ blob: Blob; fileName: string | null }>;
}

/** Matches ATTACHMENT_RULES on the server; the API enforces it either way. */
const ACCEPT = '.pdf,.png,.jpg,.jpeg,.docx,.xlsx';
const MAX_MB = 10;

const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

/**
 * Supporting documents on a quotation or invoice.
 *
 * A Finance Viewer sees the files but is offered no upload or remove control —
 * and the API refuses the write as well, so hiding the button is not the guard.
 * The original file name is shown; the storage key never uses it.
 */
export const AttachmentsPanel = ({
  documentId,
  api,
  attachmentsKey,
  writePermission = PERMISSIONS.QUOTATION_UPDATE,
}: {
  documentId: string;
  api: AttachmentsApi;
  attachmentsKey: readonly unknown[];
  writePermission?: Permission;
}) => {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission(writePermission);
  const inputRef = useRef<HTMLInputElement>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const query = useQuery({
    queryKey: attachmentsKey,
    queryFn: () => api.attachments(documentId),
  });

  const [progress, setProgress] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [hover, setHover] = useState(false);
  const [preview, setPreview] = useState<DocumentAttachmentRecord | null>(null);
  const [zipping, setZipping] = useState(false);
  const busy = useRef(false);
  const upload = async (files: File[]) => {
    if (!canWrite || busy.current || !files.length) return;
    busy.current = true;
    setErrors([]);
    let count = 0;
    try {
      for (const [i, file] of files.entries()) {
        setProgress('Uploading ' + (i + 1) + ' of ' + files.length);
        try {
          if (file.size > MAX_MB * 1024 * 1024) {
            setErrors((prev) => [...prev, file.name + ' exceeds the ' + MAX_MB + ' MB limit.']);
            continue;
          }
          await api.uploadAttachment(documentId, file);
          count++;
        } catch (error) {
          setErrors((prev) => [
            ...prev,
            file.name + ' — ' + (error instanceof ApiError ? error.message : 'Upload failed.'),
          ]);
        }
      }
      if (count) {
        await queryClient.invalidateQueries({ queryKey: attachmentsKey });
        toast.success(count === 1 ? '1 file attached' : count + ' files attached');
      }
    } finally {
      busy.current = false;
      setProgress('');
    }
  };
  const zip = async () => {
    setZipping(true);
    try {
      saveBlob(
        await api.attachmentZip(documentId),
        (writePermission === PERMISSIONS.INVOICE_UPDATE ? 'invoice' : 'quotation') +
          '-' +
          documentId +
          '-attachments.zip',
      );
    } catch {
      toast.error('Could not download the archive. Please try again.');
    } finally {
      setZipping(false);
    }
  };
  const deleteMutation = useMutation({
    mutationFn: (fileId: string) => api.deleteAttachment(documentId, fileId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: attachmentsKey });
      toast.success('Attachment removed — the document itself is unchanged');
    },
    onError: (error: unknown) =>
      toast.error(error instanceof ApiError ? error.message : 'Could not remove the file.'),
  });

  const download = async (attachment: DocumentAttachmentRecord) => {
    setDownloadingId(attachment.id);
    try {
      const { blob, fileName } = await api.downloadAttachment(documentId, attachment.id);
      saveBlob(blob, fileName ?? attachment.fileName);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : 'Could not download the file.');
    } finally {
      setDownloadingId(null);
    }
  };

  const attachments = query.data ?? [];

  return (
    <div className="card mb-3">
      <div className="card-header bg-white d-flex justify-content-between align-items-center">
        <span className="label-caps">Attachments</span>
        {attachments.length > 0 && (
          <span className="badge text-bg-light border">{attachments.length}</span>
        )}
      </div>

      <div className="card-body">
        {canWrite && (
          <div
            className={
              'mb-3 p-3 rounded border text-center ' +
              (hover ? 'border-success bg-success-subtle' : 'bg-light')
            }
            style={{ borderStyle: 'dashed' }}
            onDragOver={(e) => {
              e.preventDefault();
              setHover(true);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHover(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setHover(false);
              void upload(Array.from(e.dataTransfer.files));
            }}
          >
            <input
              ref={inputRef}
              type="file"
              aria-label="Attach files"
              multiple
              hidden
              accept={ACCEPT}
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = '';
                void upload(files);
              }}
            />
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              disabled={!!progress}
              onClick={() => inputRef.current?.click()}
            >
              <Upload size={14} aria-hidden /> {progress || 'Choose files'}
            </button>
            <span className="small ms-2">or drop files here</span>
            <div className="small text-secondary mt-1">
              PDF, PNG, JPG, DOCX or XLSX · up to {MAX_MB} MB each
            </div>
            {errors.length > 0 && (
              <div role="alert" className="text-danger small text-break mt-2">
                {errors.map((message, i) => (
                  <div key={i}>{message}</div>
                ))}
              </div>
            )}
          </div>
        )}
        {attachments.length > 0 && (
          <button
            type="button"
            className="btn btn-sm btn-link px-0"
            disabled={zipping || !!progress}
            onClick={() => void zip()}
          >
            <Download size={14} /> {zipping ? 'Preparing ZIP…' : 'Download all (ZIP)'}
          </button>
        )}
        {preview && (
          <Preview file={preview} api={api} id={documentId} close={() => setPreview(null)} />
        )}
        {query.isLoading && <div className="small text-secondary">Loading…</div>}

        {query.isError && (
          <div className="alert alert-danger py-2 small mb-0" role="alert">
            {query.error instanceof ApiError
              ? query.error.message
              : 'Could not load the attachments.'}
          </div>
        )}

        {!query.isLoading && !query.isError && attachments.length === 0 && (
          <div className="text-secondary small">
            <Paperclip size={14} className="me-1" aria-hidden />
            No supporting files{canWrite ? ' yet' : ''}.
          </div>
        )}

        {attachments.length > 0 && (
          <ul className="list-group list-group-flush">
            {attachments.map((attachment) => (
              <li
                key={attachment.id}
                className="list-group-item px-0 d-flex align-items-start gap-2"
              >
                <FileText size={16} className="mt-1 text-secondary" aria-hidden />
                <div className="flex-grow-1 min-w-0">
                  <div className="text-truncate">{attachment.fileName}</div>
                  <div className="small text-secondary">
                    {formatBytes(attachment.sizeBytes)} · {formatDateTime(attachment.createdAt)}
                    {attachment.createdByName ? ` · ${attachment.createdByName}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  aria-label={'Preview ' + attachment.fileName}
                  onClick={() => setPreview(attachment)}
                >
                  <Eye size={14} />
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  aria-label={`Download ${attachment.fileName}`}
                  disabled={downloadingId === attachment.id}
                  onClick={() => void download(attachment)}
                >
                  <Download size={14} aria-hidden />
                </button>
                {canWrite && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-danger"
                    aria-label={`Remove ${attachment.fileName}`}
                    disabled={deleteMutation.isPending}
                    onClick={() => {
                      if (
                        window.confirm(
                          `Remove ${attachment.fileName}? This deletes the file, not the document.`,
                        )
                      ) {
                        deleteMutation.mutate(attachment.id);
                      }
                    }}
                  >
                    <Trash2 size={14} aria-hidden />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

function Preview({
  file,
  api,
  id,
  close,
}: {
  file: DocumentAttachmentRecord;
  api: AttachmentsApi;
  id: string;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [url, setUrl] = useState('');
  const [text, setText] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    let cancelled = false,
      objectUrl = '';
    async function load() {
      try {
        if (file.mimeType.startsWith('image/') || file.mimeType === 'application/pdf') {
          const { blob } = await api.downloadAttachment(id, file.id);
          if (!cancelled) {
            objectUrl = URL.createObjectURL(blob);
            setUrl(objectUrl);
          }
        } else {
          const result = await api.attachmentText(id, file.id);
          if (!cancelled) setText(result.text || 'No readable text found.');
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    }
    void load();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      el.close();
    };
  }, [api, file, id]);
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      aria-label="Attachment preview"
      className="border-0 rounded shadow p-3"
      style={{ width: 'min(900px,94vw)', maxHeight: '92vh' }}
    >
      <div className="d-flex align-items-center justify-content-between gap-3 mb-3">
        <strong className="text-break">{file.fileName}</strong>
        <button
          type="button"
          aria-label="Close preview"
          className="btn-close flex-shrink-0"
          onClick={close}
        />
      </div>
      {failed ? (
        <p role="alert">Preview unavailable. Try downloading the file.</p>
      ) : text ? (
        <>
          <small>Text preview · formatting and images omitted</small>
          <pre className="mt-2 p-3 bg-light" style={{ maxHeight: '70vh' }}>
            {text}
          </pre>
        </>
      ) : url ? (
        file.mimeType === 'application/pdf' ? (
          <iframe
            title={file.fileName}
            src={url}
            className="w-100 border-0"
            style={{ height: '70vh' }}
          />
        ) : (
          <img
            alt={file.fileName}
            src={url}
            onError={() => setFailed(true)}
            style={{ maxHeight: '70vh', objectFit: 'contain' }}
            className="w-100"
          />
        )
      ) : (
        <p role="status">Loading preview…</p>
      )}
    </dialog>
  );
}
