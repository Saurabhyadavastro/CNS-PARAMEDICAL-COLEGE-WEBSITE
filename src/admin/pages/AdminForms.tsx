import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
  FileSpreadsheet, 
  Plus, 
  Edit, 
  MessageSquare, 
  Play, 
  Pause, 
  Copy, 
  Trash2, 
  RefreshCw, 
  Calendar,
  Inbox,
  AlertTriangle
} from 'lucide-react';
import { 
  fetchForms, 
  toggleFormStatus, 
  computeFormState, 
  subscribeFormsChange, 
  formatIstDate, 
  deleteFormAndAllFiles,
  FormItem, 
  FormStatus 
} from '../../lib/dataStore';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Skeleton } from '../../components/common/Skeleton';
import { useToast } from '../../components/ui/Toast';
import { SEO } from '../../components/common/SEO';

export const AdminForms: React.FC = () => {
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [forms, setForms] = useState<FormItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isTogglingId, setIsTogglingId] = useState<string | null>(null);

  // Exact-title Delete Modal State
  const [formToDelete, setFormToDelete] = useState<FormItem | null>(null);
  const [deleteConfirmTitle, setDeleteConfirmTitle] = useState('');
  const [isDeletingForm, setIsDeletingForm] = useState(false);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const data = await fetchForms();
      setForms(data);
    } catch (err: any) {
      console.error('Fetch forms error:', err);
      addToast({
        type: 'error',
        title: 'Error Loading Forms',
        message: err.message || 'Could not fetch forms from database.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const unsub = subscribeFormsChange(() => {
      loadData();
    });
    return unsub;
  }, []);

  const handleToggleStatus = async (form: FormItem) => {
    const nextStatus: FormStatus = form.status === 'paused' ? 'open' : 'paused';
    setIsTogglingId(form.id);
    try {
      await toggleFormStatus(form.id, nextStatus);
      addToast({
        type: 'success',
        title: nextStatus === 'open' ? 'Form Resumed' : 'Form Paused',
        message: `Form "${form.title}" is now ${nextStatus === 'open' ? 'accepting responses (if scheduled)' : 'paused'}.`,
      });
      await loadData();
    } catch (err: any) {
      console.error('Toggle form status error:', err);
      addToast({
        type: 'error',
        title: 'Update Failed',
        message: err.message || 'Could not update form status.',
      });
    } finally {
      setIsTogglingId(null);
    }
  };

  const handleCopyLink = (slug: string) => {
    const publicUrl = `${window.location.origin}/forms/${slug}`;
    navigator.clipboard.writeText(publicUrl);
    addToast({
      type: 'info',
      title: 'Link Copied',
      message: `Public link copied to clipboard: ${publicUrl}`,
    });
  };

  const handleDeleteForm = async () => {
    if (!formToDelete) return;
    if (deleteConfirmTitle.trim() !== formToDelete.title.trim()) {
      addToast({
        type: 'error',
        title: 'Title Mismatch',
        message: 'Please enter the exact form title to confirm deletion.',
      });
      return;
    }

    setIsDeletingForm(true);
    try {
      await deleteFormAndAllFiles(formToDelete.id);
      addToast({
        type: 'success',
        title: 'Form Deleted',
        message: `Form "${formToDelete.title}" and all associated files were permanently removed.`,
      });
      setFormToDelete(null);
      setDeleteConfirmTitle('');
      await loadData();
    } catch (err: any) {
      console.error('Delete form error:', err);
      addToast({
        type: 'error',
        title: 'Delete Failed',
        message: err.message || 'Could not delete form from database.',
      });
    } finally {
      setIsDeletingForm(false);
    }
  };

  return (
    <div className="space-y-6">
      <SEO
        title="Admin - Custom Forms & Surveys"
        description="Create, publish, and manage dynamic student forms, admission surveys, and application fields."
      />

      {/* Header and Create Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border-subtle">
        <div>
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-6 h-6 text-brand" />
            <h1 className="text-2xl font-extrabold text-navy">
              Dynamic Forms & Applications
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-ink-muted mt-1">
            Build customized student admission surveys, event registrations, and departmental feedback forms.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            onClick={loadData}
            isLoading={isLoading}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh
          </Button>

          <Button
            variant="accent"
            size="sm"
            onClick={() => navigate('/admin/forms/new')}
            leftIcon={<Plus className="w-4 h-4" />}
          >
            Create Form
          </Button>
        </div>
      </div>

      {/* Forms Table or Skeletons */}
      {isLoading ? (
        <Card variant="default" padding="lg" className="space-y-4">
          <Skeleton className="h-8 w-48 rounded" />
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center justify-between p-3 border border-border-subtle rounded-lg">
                <div className="space-y-2 w-1/3">
                  <Skeleton className="h-5 w-full rounded" />
                  <Skeleton className="h-3 w-1/2 rounded" />
                </div>
                <Skeleton className="h-6 w-20 rounded-full" />
                <Skeleton className="h-8 w-32 rounded" />
              </div>
            ))}
          </div>
        </Card>
      ) : forms.length === 0 ? (
        <Card variant="surface-light" padding="lg" className="text-center py-12 border-dashed">
          <FileSpreadsheet className="w-12 h-12 text-ink-light mx-auto mb-3 opacity-40" />
          <h2 className="text-base sm:text-lg font-bold text-ink">
            No Forms Created Yet
          </h2>
          <p className="text-xs sm:text-sm text-ink-muted max-w-md mx-auto mt-1 mb-6">
            Get started by building your first dynamic form with custom questions, dropdowns, and file upload attachments.
          </p>
          <Button
            variant="accent"
            size="md"
            onClick={() => navigate('/admin/forms/new')}
            leftIcon={<Plus className="w-4 h-4" />}
          >
            Create Form Now
          </Button>
        </Card>
      ) : (
        <Card variant="default" padding="none" className="overflow-hidden shadow-xs border border-border-subtle">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs" aria-label="College Forms List">
              <thead className="bg-surface-light border-b border-border-subtle text-ink font-bold uppercase tracking-wider text-2xs">
                <tr>
                  <th scope="col" className="px-5 py-3.5">Form Title & Slug</th>
                  <th scope="col" className="px-4 py-3.5">Current State</th>
                  <th scope="col" className="px-4 py-3.5">Schedule (IST)</th>
                  <th scope="col" className="px-4 py-3.5 text-center">Responses</th>
                  <th scope="col" className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {forms.map((form) => {
                  const state = computeFormState(form);
                  const isToggling = isTogglingId === form.id;

                  return (
                    <tr key={form.id} className="hover:bg-surface-light/60 transition-colors">
                      {/* Title & Slug */}
                      <td className="px-5 py-4 min-w-[220px]">
                        <div className="font-bold text-sm text-ink">{form.title}</div>
                        <div className="flex items-center gap-1.5 text-2xs text-ink-light font-mono mt-1">
                          <span>/forms/{form.slug}</span>
                          <button
                            type="button"
                            onClick={() => handleCopyLink(form.slug)}
                            title="Copy public link"
                            className="text-brand hover:text-brand-dark p-0.5 rounded"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        </div>
                        {form.description && (
                          <p className="text-2xs text-ink-muted line-clamp-1 mt-1 max-w-xs">
                            {form.description}
                          </p>
                        )}
                      </td>

                      {/* State Badge */}
                      <td className="px-4 py-4 whitespace-nowrap">
                        <Badge variant={state.variant} size="sm" className="font-semibold">
                          {state.label}
                        </Badge>
                      </td>

                      {/* Schedule info in IST */}
                      <td className="px-4 py-4 whitespace-nowrap text-2xs text-ink-muted">
                        {form.opens_at ? (
                          <div className="flex items-center gap-1 text-ink">
                            <Calendar className="w-3 h-3 text-brand" />
                            <span>Opens: {formatIstDate(form.opens_at)}</span>
                          </div>
                        ) : null}
                        {form.closes_at ? (
                          <div className="flex items-center gap-1 mt-1 text-ink-light">
                            <Calendar className="w-3 h-3 text-ink-light" />
                            <span>Closes: {formatIstDate(form.closes_at)}</span>
                          </div>
                        ) : null}
                        {!form.opens_at && !form.closes_at && (
                          <span className="text-ink-light">No schedule limits</span>
                        )}
                      </td>

                      {/* Response Count */}
                      <td className="px-4 py-4 text-center whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-surface-light border border-border-subtle text-ink">
                          <Inbox className="w-3.5 h-3.5 text-brand" />
                          <span>{form.response_count || 0}</span>
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="px-5 py-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {/* Edit Button */}
                          <Link to={`/admin/forms/${form.id}/edit`}>
                            <Button
                              variant="secondary"
                              size="sm"
                              className="h-8 px-2.5 text-xs"
                              leftIcon={<Edit className="w-3.5 h-3.5" />}
                            >
                              Edit
                            </Button>
                          </Link>

                          {/* Responses Link */}
                          <Link to={`/admin/forms/${form.id}/responses`}>
                            <Button
                              variant="secondary"
                              size="sm"
                              className="h-8 px-2.5 text-xs text-brand hover:text-brand-dark"
                              leftIcon={<MessageSquare className="w-3.5 h-3.5" />}
                            >
                              Responses
                            </Button>
                          </Link>

                          {/* Pause / Resume Button */}
                          {form.status !== 'draft' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              isLoading={isToggling}
                              onClick={() => handleToggleStatus(form)}
                              title={form.status === 'paused' ? 'Resume accepting responses' : 'Pause form responses'}
                              className={`h-8 px-2 text-xs ${
                                form.status === 'paused'
                                  ? 'text-emerald-600 hover:bg-emerald-50'
                                  : 'text-amber-600 hover:bg-amber-50'
                              }`}
                            >
                              {form.status === 'paused' ? (
                                <Play className="w-3.5 h-3.5" />
                              ) : (
                                <Pause className="w-3.5 h-3.5" />
                              )}
                            </Button>
                          )}

                          {/* Copy Link Button */}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleCopyLink(form.slug)}
                            title="Copy public URL"
                            className="h-8 px-2 text-xs text-ink-muted hover:text-ink"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </Button>

                          {/* Delete Form Button */}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setFormToDelete(form);
                              setDeleteConfirmTitle('');
                            }}
                            title="Delete form and all responses"
                            className="h-8 px-2 text-xs text-status-error/70 hover:text-status-error hover:bg-status-error-soft"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Exact-title Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(formToDelete)}
        onClose={() => {
          if (!isDeletingForm) {
            setFormToDelete(null);
            setDeleteConfirmTitle('');
          }
        }}
        title={`Delete "${formToDelete?.title}"?`}
        description="Permanently delete this form, all response records, and uploaded applicant files."
      >
        <div className="space-y-4">
          {/* Warning Box */}
          <div className="p-3.5 bg-status-error-soft/40 border border-status-error/20 rounded-md text-xs text-status-error space-y-2">
            <div className="flex items-center gap-2 font-bold text-sm">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Permanent Deletion Warning</span>
            </div>
            <p className="text-2xs text-ink-muted">
              Deleting this form will permanently remove:
            </p>
            <ul className="list-disc list-inside text-2xs text-ink-muted space-y-0.5 ml-1">
              <li>The form definition and all configured question fields</li>
              <li>Every submitted applicant response snapshot</li>
              <li>All uploaded documents and images from private cloud storage</li>
            </ul>
          </div>

          {/* Suggestion to Pause */}
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-900">
            <p className="font-semibold flex items-center gap-1.5">
              <span>💡 Safer Alternative: Consider Pausing Instead</span>
            </p>
            <p className="text-2xs text-amber-800 mt-1">
              If you only want to stop receiving new responses, toggle the form status to <strong>Paused</strong> instead of deleting it. Pausing prevents public submissions while keeping all past data and uploaded documents safe.
            </p>
          </div>

          {/* Exact Title Confirmation Input */}
          <div>
            <label htmlFor="confirm-form-title" className="block text-xs font-bold text-ink mb-1.5">
              To confirm, type the exact form title: <span className="font-mono text-brand select-all">"{formToDelete?.title}"</span>
            </label>
            <input
              type="text"
              id="confirm-form-title"
              value={deleteConfirmTitle}
              onChange={(e) => setDeleteConfirmTitle(e.target.value)}
              placeholder={formToDelete?.title}
              disabled={isDeletingForm}
              className="w-full rounded-md border border-border bg-white px-3 py-2 text-xs text-ink font-medium focus:outline-none focus:ring-2 focus:ring-status-error"
              autoFocus
            />
          </div>

          {/* Modal Actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-subtle">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setFormToDelete(null);
                setDeleteConfirmTitle('');
              }}
              disabled={isDeletingForm}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              isLoading={isDeletingForm}
              disabled={deleteConfirmTitle.trim() !== formToDelete?.title.trim()}
              onClick={handleDeleteForm}
              leftIcon={<Trash2 className="w-3.5 h-3.5" />}
            >
              Permanently Delete Form
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
export default AdminForms;
