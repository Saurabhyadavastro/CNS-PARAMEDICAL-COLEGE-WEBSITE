import React, { useState, useEffect, useRef } from 'react';
import { 
  Link2, 
  Plus, 
  Edit, 
  Trash2, 
  RefreshCw, 
  ExternalLink, 
  AlertTriangle, 
  Folder, 
  ArrowUpDown
} from 'lucide-react';
import { 
  fetchImportantLinks, 
  saveImportantLink, 
  deleteImportantLink, 
  toggleImportantLinkActive, 
  subscribeImportantLinksChange, 
  ImportantLinkItem 
} from '../../lib/dataStore';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Textarea } from '../../components/ui/Textarea';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Skeleton } from '../../components/common/Skeleton';
import { useToast } from '../../components/ui/Toast';
import { SEO } from '../../components/common/SEO';

const DEFAULT_CATEGORIES = [
  'Official Portals',
  'Examination & Results',
  'Regulatory Councils',
  'Student Resources',
  'Admissions & Entrance',
  'General',
];

export const AdminLinks: React.FC = () => {
  const { addToast } = useToast();

  const [links, setLinks] = useState<ImportantLinkItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Form State
  const [editingLink, setEditingLink] = useState<ImportantLinkItem | null>(null);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Official Portals');
  const [displayOrder, setDisplayOrder] = useState<number>(0);
  const [isActive, setIsActive] = useState<boolean>(true);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);

  // Delete Confirmation Modal State
  const [deleteCandidate, setDeleteCandidate] = useState<ImportantLinkItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const deleteTriggerRef = useRef<HTMLElement | null>(null);

  // Toggle active in progress tracking
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const formRef = useRef<HTMLDivElement>(null);

  const loadLinks = async () => {
    setIsLoading(true);
    try {
      const data = await fetchImportantLinks(false);
      setLinks(data);
    } catch (err: any) {
      console.error('Fetch links error:', err);
      addToast({
        type: 'error',
        title: 'Error Loading Links',
        message: err?.message || 'Could not fetch important links from database.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadLinks();
    const unsubscribe = subscribeImportantLinksChange(() => {
      loadLinks();
    });
    return unsubscribe;
  }, []);

  // Compute existing categories from data + defaults
  const existingCategories = Array.from(
    new Set([
      ...DEFAULT_CATEGORIES,
      ...links.map((l) => l.category).filter(Boolean),
    ])
  );

  const resetForm = () => {
    setEditingLink(null);
    setTitle('');
    setUrl('');
    setDescription('');
    setCategory('Official Portals');
    setDisplayOrder(links.length > 0 ? Math.max(...links.map((l) => l.display_order || 0)) + 1 : 1);
    setIsActive(true);
    setFormErrors({});
  };

  const startEdit = (item: ImportantLinkItem) => {
    setEditingLink(item);
    setTitle(item.title);
    setUrl(item.url);
    setDescription(item.description || '');
    setCategory(item.category);
    setDisplayOrder(item.display_order ?? 0);
    setIsActive(item.is_active);
    setFormErrors({});
    
    // Smooth scroll up to the form
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const titleInput = document.getElementById('link-title');
    titleInput?.focus();
  };

  const validateForm = () => {
    const errors: Record<string, string> = {};

    // Title validation: 2-150 characters
    const trimmedTitle = title.trim();
    if (!trimmedTitle || trimmedTitle.length < 2) {
      errors.title = 'Title must be at least 2 characters long.';
    } else if (trimmedTitle.length > 150) {
      errors.title = 'Title cannot exceed 150 characters.';
    }

    // URL validation: must start with http:// or https://
    const trimmedUrl = url.trim();
    if (!trimmedUrl) {
      errors.url = 'Destination URL is required.';
    } else if (!/^https?:\/\/.+/i.test(trimmedUrl)) {
      errors.url = 'URL must start with http:// or https://';
    }

    // Description validation: optional, max 300 characters
    if (description && description.length > 300) {
      errors.description = `Description cannot exceed 300 characters (currently ${description.length}).`;
    }

    // Category validation: free text, not empty
    if (!category.trim()) {
      errors.category = 'Please specify or select a category.';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSaveLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) {
      addToast({
        type: 'error',
        title: 'Validation Error',
        message: 'Please resolve form errors before saving.',
      });
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        title: title.trim(),
        url: url.trim(),
        description: description.trim() || null,
        category: category.trim(),
        display_order: Number.isFinite(Number(displayOrder)) ? Number(displayOrder) : 0,
        is_active: isActive,
      };

      const saved = await saveImportantLink(payload, editingLink?.id);

      addToast({
        type: 'success',
        title: editingLink ? 'Link Updated' : 'Link Added',
        message: `"${saved.title}" has been saved successfully.`,
      });

      resetForm();
      await loadLinks();
    } catch (err: any) {
      console.error('Save link error:', err);
      addToast({
        type: 'error',
        title: 'Save Failed',
        message: err?.message || 'Could not save link to database.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (item: ImportantLinkItem) => {
    setTogglingId(item.id);
    try {
      const updated = await toggleImportantLinkActive(item.id, item.is_active);
      addToast({
        type: 'success',
        title: updated.is_active ? 'Link Activated' : 'Link Deactivated',
        message: `"${item.title}" is now ${updated.is_active ? 'visible to the public' : 'hidden from public view'}.`,
      });
      await loadLinks();
    } catch (err: any) {
      console.error('Toggle link error:', err);
      addToast({
        type: 'error',
        title: 'Status Update Failed',
        message: err?.message || 'Could not update link visibility.',
      });
    } finally {
      setTogglingId(null);
    }
  };

  const openDeleteDialog = (item: ImportantLinkItem, trigger?: HTMLElement | null) => {
    deleteTriggerRef.current = trigger || (document.activeElement as HTMLElement) || null;
    setDeleteCandidate(item);
  };

  const closeDeleteDialog = () => {
    setDeleteCandidate(null);
    setTimeout(() => {
      if (deleteTriggerRef.current && document.body.contains(deleteTriggerRef.current)) {
        deleteTriggerRef.current.focus();
      }
    }, 50);
  };

  const handleDelete = async () => {
    if (!deleteCandidate) return;
    setIsDeleting(true);
    try {
      await deleteImportantLink(deleteCandidate.id);
      addToast({
        type: 'success',
        title: 'Link Deleted',
        message: `"${deleteCandidate.title}" was permanently removed.`,
      });

      // If the link currently being edited was deleted, reset form
      if (editingLink?.id === deleteCandidate.id) {
        resetForm();
      }

      closeDeleteDialog();
      await loadLinks();
    } catch (err: any) {
      console.error('Delete link error:', err);
      addToast({
        type: 'error',
        title: 'Deletion Failed',
        message: err?.message || 'Could not delete link from database.',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  // Group links by category
  const linksByCategory = links.reduce<Record<string, ImportantLinkItem[]>>((acc, link) => {
    const cat = link.category || 'General';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(link);
    return acc;
  }, {});

  // Sort links in each category by display_order then title
  Object.keys(linksByCategory).forEach((cat) => {
    linksByCategory[cat].sort((a, b) => {
      if ((a.display_order ?? 0) !== (b.display_order ?? 0)) {
        return (a.display_order ?? 0) - (b.display_order ?? 0);
      }
      return a.title.localeCompare(b.title);
    });
  });

  const categoryNames = Object.keys(linksByCategory).sort();

  return (
    <div className="space-y-6">
      <SEO
        title="Manage Important Links | Admin Console"
        description="Manage official portals, university links, regulatory boards, and external resources for C.N.S. Paramedical College."
      />

      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-surface p-6 rounded-xl border border-border-subtle shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-ink">
              Important Links Directory
            </h1>
            <Badge variant="brand" size="sm">{links.length} total</Badge>
          </div>
          <p className="text-xs sm:text-sm text-ink-muted mt-1">
            Publish external student resources, Uttar Pradesh state medical portals, and affiliations.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Button
            variant="secondary"
            size="sm"
            onClick={loadLinks}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh
          </Button>

          <Button
            variant="navy"
            size="sm"
            onClick={() => {
              resetForm();
              formRef.current?.scrollIntoView({ behavior: 'smooth' });
              document.getElementById('link-title')?.focus();
            }}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
          >
            New Link
          </Button>
        </div>
      </div>

      {/* Link Creation / Editing Form Card */}
      <div ref={formRef}>
        <Card variant="surface-light" padding="lg" className="border-border-subtle shadow-sm">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-border-subtle">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-ink flex items-center gap-2">
                <Link2 className="w-5 h-5 text-brand" />
                <span>{editingLink ? 'Edit Important Link' : 'Add New Important Link'}</span>
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                {editingLink
                  ? `Updating record: "${editingLink.title}"`
                  : 'Add a verified web destination for students, counselors, or staff.'}
              </p>
            </div>

            {editingLink && (
              <Button
                variant="ghost"
                size="sm"
                onClick={resetForm}
                className="text-ink-muted hover:text-ink text-xs"
              >
                Cancel Edit
              </Button>
            )}
          </div>

          <form onSubmit={handleSaveLink} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Title Input */}
              <Input
                id="link-title"
                label="Link Title *"
                placeholder="e.g. UP State Medical Faculty Examination Portal"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                error={formErrors.title}
                helperText="2 to 150 characters descriptive title"
                required
              />

              {/* URL Input */}
              <Input
                id="link-url"
                label="Destination URL *"
                placeholder="https://online.upsmfac.org/..."
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                error={formErrors.url}
                helperText="Must start with http:// or https://"
                required
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Category Input with Datalist & Suggestions */}
              <div className="md:col-span-2 space-y-1.5">
                <Input
                  id="link-category"
                  label="Category *"
                  placeholder="e.g. Official Portals, Examination & Results"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  list="category-suggestions"
                  error={formErrors.category}
                  helperText="Select an existing category or enter a new one"
                  required
                />
                <datalist id="category-suggestions">
                  {existingCategories.map((cat) => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>

                {/* Category Pill Suggestions */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-2xs font-semibold text-ink-light flex items-center gap-1">
                    <Folder className="w-3 h-3 text-brand" /> Suggestions:
                  </span>
                  {existingCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`text-2xs px-2.5 py-0.5 rounded-full border transition-all ${
                        category.toLowerCase() === cat.toLowerCase()
                          ? 'bg-brand text-white border-brand font-bold shadow-xs'
                          : 'bg-surface text-ink-muted border-border-subtle hover:border-brand hover:text-brand'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {/* Display Order */}
              <div>
                <Input
                  id="link-display-order"
                  type="number"
                  label="Display Order"
                  placeholder="0"
                  value={displayOrder.toString()}
                  onChange={(e) => setDisplayOrder(parseInt(e.target.value, 10) || 0)}
                  helperText="Lower numbers appear first"
                  leftIcon={<ArrowUpDown className="w-3.5 h-3.5 text-ink-light" />}
                />
              </div>
            </div>

            {/* Optional Description */}
            <Textarea
              id="link-description"
              label="Optional Description"
              rows={2}
              placeholder="Brief summary or helpful instruction regarding this link (max 300 characters)..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              error={formErrors.description}
              helperText={`${description.length}/300 characters`}
            />

            {/* Active Toggle & Action Buttons */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-border-subtle">
              <label className="flex items-center gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  id="link-is-active"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded border-border-subtle text-brand focus:ring-brand h-4 w-4 cursor-pointer"
                />
                <span className="text-xs sm:text-sm font-semibold text-ink">
                  Active (Visible on public college website)
                </span>
                <Badge variant={isActive ? 'success' : 'neutral'} size="sm">
                  {isActive ? 'Published' : 'Hidden'}
                </Badge>
              </label>

              <div className="flex items-center gap-3 justify-end">
                {editingLink && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="md"
                    onClick={resetForm}
                    disabled={isSaving}
                  >
                    Cancel
                  </Button>
                )}
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  isLoading={isSaving}
                  disabled={isSaving}
                  leftIcon={<Plus className="w-4 h-4" />}
                >
                  {editingLink ? 'Update Link' : 'Add Link'}
                </Button>
              </div>
            </div>
          </form>
        </Card>
      </div>

      {/* Important Links List Grouped by Category */}
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-ink flex items-center gap-2">
            <Folder className="w-5 h-5 text-brand" />
            <span>Links by Category</span>
          </h2>
          <span className="text-xs text-ink-muted">
            {categoryNames.length} {categoryNames.length === 1 ? 'category' : 'categories'} configured
          </span>
        </div>

        {isLoading ? (
          <div className="space-y-4">
            <Skeleton variant="card" className="h-28 w-full" />
            <Skeleton variant="card" className="h-28 w-full" />
            <Skeleton variant="card" className="h-28 w-full" />
          </div>
        ) : links.length === 0 ? (
          <Card variant="default" padding="lg" className="text-center py-12">
            <Link2 className="w-12 h-12 mx-auto mb-3 text-ink-light" />
            <h3 className="font-bold text-base text-ink mb-1">No Important Links Added Yet</h3>
            <p className="text-xs text-ink-muted mb-4 max-w-md mx-auto">
              Use the form above to publish your first external portal, result link, or nursing board link.
            </p>
          </Card>
        ) : (
          categoryNames.map((catName) => {
            const catLinks = linksByCategory[catName] || [];
            return (
              <div key={catName} className="space-y-3">
                {/* Category Header */}
                <div className="flex items-center justify-between bg-surface-muted/60 px-4 py-2.5 rounded-lg border border-border-subtle">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-ink text-sm sm:text-base">{catName}</span>
                    <Badge variant="brand" size="sm">{catLinks.length}</Badge>
                  </div>
                  <span className="text-2xs text-ink-light">Grouped Category</span>
                </div>

                {/* Category Links Table */}
                <Card variant="default" padding="none" className="overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-border-subtle text-left text-xs sm:text-sm">
                      <thead className="bg-surface-light text-ink font-semibold uppercase text-xs">
                        <tr>
                          <th scope="col" className="px-4 py-3 w-16">Order</th>
                          <th scope="col" className="px-4 py-3">Link Title & Details</th>
                          <th scope="col" className="px-4 py-3">Destination URL</th>
                          <th scope="col" className="px-4 py-3 w-28">Status</th>
                          <th scope="col" className="px-4 py-3 text-right w-44">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-subtle text-ink">
                        {catLinks.map((item) => (
                          <tr
                            key={item.id}
                            className={`hover:bg-surface-light transition-colors ${
                              editingLink?.id === item.id ? 'bg-brand-faint/50' : ''
                            }`}
                          >
                            <td className="px-4 py-3 whitespace-nowrap font-mono text-ink-muted">
                              <Badge variant="neutral" size="sm">#{item.display_order ?? 0}</Badge>
                            </td>

                            <td className="px-4 py-3">
                              <div className="font-bold text-ink text-sm flex items-center gap-2">
                                <span>{item.title}</span>
                                {editingLink?.id === item.id && (
                                  <Badge variant="brand" size="sm">Editing</Badge>
                                )}
                              </div>
                              {item.description && (
                                <p className="text-xs text-ink-muted mt-0.5 line-clamp-2 max-w-xl">
                                  {item.description}
                                </p>
                              )}
                            </td>

                            <td className="px-4 py-3">
                              <a
                                href={item.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs text-brand hover:underline font-mono truncate max-w-xs group"
                                title={`Open ${item.url} in a new tab`}
                              >
                                <span className="truncate">{item.url}</span>
                                <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-70 group-hover:opacity-100" />
                                <span className="sr-only">(opens in a new tab)</span>
                              </a>
                            </td>

                            <td className="px-4 py-3 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleToggleActive(item)}
                                disabled={togglingId === item.id}
                                className="inline-flex items-center gap-1.5 focus:outline-none focus-ring rounded"
                                title={`Click to ${item.is_active ? 'deactivate' : 'activate'}`}
                              >
                                <Badge
                                  variant={item.is_active ? 'success' : 'neutral'}
                                  size="sm"
                                  className="cursor-pointer hover:opacity-80 transition-opacity"
                                >
                                  {item.is_active ? 'Active' : 'Inactive'}
                                </Badge>
                              </button>
                            </td>

                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => startEdit(item)}
                                  className="text-brand hover:text-brand-dark"
                                  leftIcon={<Edit className="w-3.5 h-3.5" />}
                                >
                                  Edit
                                </Button>

                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={(e) => openDeleteDialog(item, e.currentTarget)}
                                  className="text-status-error hover:text-red-800 hover:bg-status-error/10"
                                  leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                                >
                                  Delete
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              </div>
            );
          })
        )}
      </div>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteCandidate)}
        onClose={closeDeleteDialog}
        title="Delete Important Link"
        size="sm"
      >
        {deleteCandidate && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-lg bg-status-error/10 border border-status-error/30 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-status-error shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <p className="font-bold text-status-error">Permanent Deletion Warning</p>
                <p className="text-ink">
                  Are you sure you want to permanently delete{' '}
                  <span className="font-bold">"{deleteCandidate.title}"</span>?
                </p>
                <p className="text-status-error font-medium">
                  This action cannot be undone and will immediately remove the link from the public website.
                </p>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-surface-light border border-border-subtle text-xs space-y-1">
              <div className="flex items-center justify-between text-ink-muted">
                <span>Category:</span>
                <span className="font-semibold text-ink">{deleteCandidate.category}</span>
              </div>
              <div className="flex items-center justify-between text-ink-muted">
                <span>Target URL:</span>
                <span className="font-mono text-brand truncate max-w-[200px]">{deleteCandidate.url}</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-border-subtle">
              <Button
                variant="ghost"
                size="sm"
                onClick={closeDeleteDialog}
                disabled={isDeleting}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={handleDelete}
                isLoading={isDeleting}
                disabled={isDeleting}
                leftIcon={<Trash2 className="w-3.5 h-3.5" />}
              >
                Permanently Delete
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};