import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { TemplateRecord } from '@app/shared';
import { Field, inputClass } from '@/components/form';
import { useToast } from '@/components/Toast';
import { ApiError } from '@/services/api-client';
import { templateKeys, templatesApi } from '@/services/templates-api';

/**
 * Renaming a template.
 *
 * Only the label changes. The layout it was built on and the configuration of
 * each version are untouched, and so is the internal key — which means renaming
 * cannot alter how a single already-issued document reprints.
 */
export const RenameTemplateModal = ({
  template,
  onClose,
}: {
  template: TemplateRecord | null;
  onClose: () => void;
}) => {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (!template) return;
    setName(template.name);
    setDescription(template.description ?? '');
  }, [template]);

  const mutation = useMutation({
    mutationFn: () =>
      templatesApi.update(template!.id, {
        name: name.trim(),
        description: description.trim() === '' ? null : description.trim(),
      }),
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: templateKeys.all });
      toast.success(`Renamed to ${saved.name}`);
      onClose();
    },
    onError: (error: unknown) =>
      toast.error(error instanceof ApiError ? error.message : 'Could not rename the template.'),
  });

  if (!template) return null;

  const trimmed = name.trim();
  const tooShort = trimmed.length < 2;

  return (
    <>
      <div className="modal fade show d-block" role="dialog" aria-modal="true" tabIndex={-1}>
        <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable">
          <div className="modal-content">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (!tooShort) mutation.mutate();
              }}
            >
              <div className="modal-header">
                <h2 className="modal-title h6">Rename template</h2>
                <button type="button" className="btn-close" aria-label="Close" onClick={onClose} />
              </div>

              <div className="modal-body">
                <Field
                  label="Name"
                  htmlFor="templateName"
                  required
                  error={
                    tooShort && name !== '' ? { message: 'Use at least 2 characters' } : undefined
                  }
                >
                  <input
                    id="templateName"
                    autoFocus
                    className={inputClass(tooShort && name !== '')}
                    value={name}
                    maxLength={100}
                    onChange={(event) => setName(event.target.value)}
                  />
                </Field>

                <Field
                  label="Description"
                  htmlFor="templateDescription"
                  help="One line, shown under the name on this screen"
                  className="mb-0"
                >
                  <textarea
                    id="templateDescription"
                    rows={2}
                    className="form-control"
                    value={description}
                    maxLength={255}
                    onChange={(event) => setDescription(event.target.value)}
                  />
                </Field>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-sm btn-light" onClick={onClose}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-sm btn-primary"
                  disabled={tooShort || mutation.isPending}
                >
                  {mutation.isPending ? 'Saving…' : 'Save name'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
      <div className="modal-backdrop fade show" />
    </>
  );
};
