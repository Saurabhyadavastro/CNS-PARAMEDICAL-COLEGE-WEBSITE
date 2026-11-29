import React, { useState, useEffect, useRef } from 'react';
import { 
  Bell, 
  Plus, 
  Edit, 
  Trash2, 
  RefreshCw, 
  ExternalLink,
  Image as ImageIcon,
  FileText,
  Upload,
  X
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { 
  fetchNotices as loadNoticesFromStore, 
  saveNotice as persistNotice, 
  deleteNotice as removeNotice, 
  toggleNoticeActive as switchNoticeActive, 
  subscribeNoticesChange, 
  getNoticePublicUrl,
  NoticeItem 
} from '../../lib/dataStore';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Textarea } from '../../components/ui/Textarea';
import { Select } from '../../components/ui/Select';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Skeleton } from '../../components/common/Skeleton';
import { useToast } from '../../components/ui/Toast';
import { SEO } from '../../components/common/SEO';

export const AdminNotices: React.FC = () => {
  const { addToast } = useToast();

  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingNotice, setEditingNotice] = useState<NoticeItem | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Form Fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('General');
  const [linkUrl, setLinkUrl] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [expiresAt, setExpiresAt] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // Image Attachment State (JPG, PNG, WebP, max 2MB)
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [existingImagePath, setExistingImagePath] = useState<string | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  // PDF Attachment State (PDF only, max 5MB, %PDF- magic bytes check)
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [existingAttachmentPath, setExistingAttachmentPath] = useState<string | null>(null);
  const [existingAttachmentName, setExistingAttachmentName] = useState<string | null>(null);
  const [removePdf, setRemovePdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  // Delete State
  const [deleteCandidate, setDeleteCandidate] = useState<NoticeItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const categoryOptions = [
    { label: 'General Announcement', value: 'General' },
    { label: 'Admissions Notice', value: 'Admissions' },
    { label: 'Examination Schedule', value: 'Examination' },
    { label: 'Academic & Syllabus', value: 'Academic' },
  ];

  const fetchNotices = async () => {
    setIsLoading(true);
    try {
      const data = await loadNoticesFromStore(false);
      setNotices(data);
    } catch (err: any) {
      console.error('Fetch notices error:', err);
      addToast({
        type: 'error',
        title: 'Error Loading Notices',
        message: err?.message || 'Could not fetch notices.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchNotices();
    const unsubscribe = subscribeNoticesChange(() => {
      fetchNotices();
    });
    return unsubscribe;
  }, []);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setImageError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    const validExt = /\.(jpe?g|png|webp)$/i.test(file.name);
    if (!validTypes.includes(file.type) && !validExt) {
      setImageError('Invalid image format. Only JPG, PNG, and WebP images are allowed.');
      if (imageInputRef.current) imageInputRef.current.value = '';
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setImageError(`Image size must be 2 MB or smaller. (Selected: ${(file.size / (1024 * 1024)).toFixed(2)} MB)`);
      if (imageInputRef.current) imageInputRef.current.value = '';
      return;
    }

    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    setRemoveImage(false);
  };

  const handlePdfChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setPdfError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setPdfError('Invalid document format. Only PDF files are allowed.');
      if (pdfInputRef.current) pdfInputRef.current.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setPdfError(`PDF file size must be 5 MB or smaller. (Selected: ${(file.size / (1024 * 1024)).toFixed(2)} MB)`);
      if (pdfInputRef.current) pdfInputRef.current.value = '';
      return;
    }

    // Magic bytes check for %PDF-
    try {
      const slice = file.slice(0, 5);
      const buffer = await slice.arrayBuffer();
      const header = new TextDecoder('ascii').decode(buffer);
      if (!header.startsWith('%PDF-')) {
        setPdfError('Invalid PDF file content. File must be a valid PDF document starting with "%PDF-".');
        if (pdfInputRef.current) pdfInputRef.current.value = '';
        return;
      }
    } catch (err) {
      setPdfError('Could not verify PDF file content.');
      if (pdfInputRef.current) pdfInputRef.current.value = '';
      return;
    }

    setPdfFile(file);
    setRemovePdf(false);
  };

  const openAddModal = () => {
    setEditingNotice(null);
    setTitle('');
    setDescription('');
    setCategory('General');
    setLinkUrl('');
    setIsActive(true);
    setExpiresAt('');
    setFormErrors({});

    // Reset attachments
    setImageFile(null);
    setImagePreview(null);
    setExistingImagePath(null);
    setRemoveImage(false);
    setImageError(null);

    setPdfFile(null);
    setExistingAttachmentPath(null);
    setExistingAttachmentName(null);
    setRemovePdf(false);
    setPdfError(null);

    if (imageInputRef.current) imageInputRef.current.value = '';
    if (pdfInputRef.current) pdfInputRef.current.value = '';

    setIsModalOpen(true);
  };

  const openEditModal = (notice: NoticeItem) => {
    setEditingNotice(notice);
    setTitle(notice.title);
    setDescription(notice.description);
    setCategory(notice.category);
    setLinkUrl(notice.link_url || '');
    setIsActive(notice.is_active);
    setExpiresAt(notice.expires_at ? notice.expires_at.split('T')[0] : '');
    setFormErrors({});

    // Attachments
    setImageFile(null);
    setExistingImagePath(notice.image_path || null);
    setImagePreview(notice.image_path ? getNoticePublicUrl(notice.image_path) : null);
    setRemoveImage(false);
    setImageError(null);

    setPdfFile(null);
    setExistingAttachmentPath(notice.attachment_path || null);
    setExistingAttachmentName(notice.attachment_name || null);
    setRemovePdf(false);
    setPdfError(null);

    if (imageInputRef.current) imageInputRef.current.value = '';
    if (pdfInputRef.current) pdfInputRef.current.value = '';

    setIsModalOpen(true);
  };

  const toggleNoticeActive = async (notice: NoticeItem) => {
    try {
      const newStatus = await switchNoticeActive(notice.id, notice.is_active);

      addToast({
        type: 'success',
        title: newStatus ? 'Notice Activated' : 'Notice Deactivated',
        message: `Notice status updated to ${newStatus ? 'Active' : 'Inactive'}.`,
      });
      fetchNotices();
    } catch (err: any) {
      console.error('Toggle error:', err);
      addToast({
        type: 'error',
        title: 'Update Failed',
        message: err?.message || 'Could not toggle notice status.',
      });
    }
  };

  const validateForm = () => {
    const errs: Record<string, string> = {};
    if (!title.trim() || title.trim().length < 5) errs.title = 'Title must be at least 5 characters.';
    if (!description.trim() || description.trim().length < 5) errs.description = 'Description must be at least 5 characters.';
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSaveNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;
    if (imageError || pdfError) {
      addToast({
        type: 'error',
        title: 'File Validation Error',
        message: imageError || pdfError || 'Please fix attachment errors before saving.',
      });
      return;
    }

    setIsSaving(true);
    const uploadedPaths: string[] = [];
    const oldFilesToRemove: string[] = [];

    try {
      const noticeId = editingNotice ? editingNotice.id : crypto.randomUUID();

      let finalImagePath = removeImage ? null : existingImagePath;
      let finalAttachmentPath = removePdf ? null : existingAttachmentPath;
      let finalAttachmentName = removePdf ? null : existingAttachmentName;

      if (removeImage && existingImagePath) {
        oldFilesToRemove.push(existingImagePath);
      }
      if (removePdf && existingAttachmentPath) {
        oldFilesToRemove.push(existingAttachmentPath);
      }

      // 1. Upload new image if provided
      if (imageFile) {
        const ext = imageFile.name.split('.').pop()?.toLowerCase() || 'jpg';
        const imageStoragePath = `${noticeId}/${crypto.randomUUID()}.${ext}`;
        const contentType = imageFile.type || (ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg');

        const { error: uploadImgErr } = await supabase.storage
          .from('notice-files')
          .upload(imageStoragePath, imageFile, {
            upsert: false,
            contentType,
          });

        if (uploadImgErr) {
          throw new Error(`Failed to upload notice image: ${uploadImgErr.message}`);
        }

        uploadedPaths.push(imageStoragePath);
        if (existingImagePath) {
          oldFilesToRemove.push(existingImagePath);
        }
        finalImagePath = imageStoragePath;
      }

      // 2. Upload new PDF if provided
      if (pdfFile) {
        const pdfStoragePath = `${noticeId}/${crypto.randomUUID()}.pdf`;
        const { error: uploadPdfErr } = await supabase.storage
          .from('notice-files')
          .upload(pdfStoragePath, pdfFile, {
            upsert: false,
            contentType: 'application/pdf',
          });

        if (uploadPdfErr) {
          throw new Error(`Failed to upload notice PDF attachment: ${uploadPdfErr.message}`);
        }

        uploadedPaths.push(pdfStoragePath);
        if (existingAttachmentPath) {
          oldFilesToRemove.push(existingAttachmentPath);
        }
        finalAttachmentPath = pdfStoragePath;
        finalAttachmentName = pdfFile.name;
      }

      // 3. Save notice row in Supabase
      const payload = {
        id: noticeId,
        title: title.trim(),
        description: description.trim(),
        category,
        link_url: linkUrl.trim() || null,
        is_active: isActive,
        expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
        published_at: editingNotice ? editingNotice.published_at : new Date().toISOString(),
        image_path: finalImagePath,
        attachment_path: finalAttachmentPath,
        attachment_name: finalAttachmentName,
      };

      await persistNotice(payload, editingNotice?.id);

      // 4. Remove old replaced/deleted files from storage
      if (oldFilesToRemove.length > 0) {
        try {
          await supabase.storage.from('notice-files').remove(oldFilesToRemove);
        } catch (storageErr) {
          console.warn('Storage purge warning:', storageErr);
        }
      }

      addToast({
        type: 'success',
        title: editingNotice ? 'Notice Updated' : 'Notice Published',
        message: 'The circular has been saved successfully.',
      });

      setIsModalOpen(false);
      fetchNotices();
    } catch (err: any) {
      console.error('Save notice error:', err);
      // Clean up newly uploaded files on error
      if (uploadedPaths.length > 0) {
        try {
          await supabase.storage.from('notice-files').remove(uploadedPaths);
        } catch (e) {
          console.warn('Rollback file purge warning:', e);
        }
      }
      addToast({
        type: 'error',
        title: 'Save Failed',
        message: err?.message || 'Could not save notice.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteCandidate) return;
    setIsDeleting(true);

    try {
      const filesToRemove = [
        deleteCandidate.image_path,
        deleteCandidate.attachment_path,
      ].filter(Boolean) as string[];

      await removeNotice(deleteCandidate.id, filesToRemove);

      addToast({
        type: 'success',
        title: 'Notice Deleted',
        message: 'Notice was permanently removed.',
      });

      setDeleteCandidate(null);
      fetchNotices();
    } catch (err: any) {
      console.error('Delete notice error:', err);
      addToast({
        type: 'error',
        title: 'Deletion Failed',
        message: err?.message || 'Could not delete notice.',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <SEO
        title="Manage Notices & Circulars"
        description="Administrative management of academic circulars and notices for C.N.S. Paramedical and Nursing College."
      />

      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-surface p-6 rounded-xl border border-border-subtle shadow-sm">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-ink">
            Notices & Circulars Management
          </h1>
          <p className="text-xs sm:text-sm text-ink-muted">
            Publish official announcements, set expiry dates, and toggle ticker visibility.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={fetchNotices}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh
          </Button>

          <Button
            variant="primary"
            size="md"
            onClick={openAddModal}
            leftIcon={<Plus className="w-4 h-4" />}
          >
            Publish New Notice
          </Button>
        </div>
      </div>

      {/* Notices Table */}
      <Card variant="default" padding="none" className="overflow-hidden">
        {isLoading ? (
          <div className="p-6 space-y-3">
            <Skeleton variant="text" className="h-10 w-full" />
            <Skeleton variant="text" className="h-10 w-full" />
            <Skeleton variant="text" className="h-10 w-full" />
          </div>
        ) : notices.length === 0 ? (
          <div className="p-12 text-center text-ink-muted">
            <Bell className="w-12 h-12 mx-auto mb-2 text-ink-light" />
            <h3 className="font-bold text-base text-ink mb-1">No Notices Published</h3>
            <p className="text-xs mb-4">Click "Publish New Notice" to add your first circular.</p>
            <Button variant="primary" size="sm" onClick={openAddModal}>
              Create Notice
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border-subtle text-left text-xs sm:text-sm" aria-label="Notices table">
              <thead className="bg-surface-light text-ink font-semibold uppercase text-xs">
                <tr>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3">Category</th>
                  <th scope="col" className="px-4 py-3">Notice Title & Details</th>
                  <th scope="col" className="px-4 py-3">Published Date</th>
                  <th scope="col" className="px-4 py-3">Expires</th>
                  <th scope="col" className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle text-ink">
                {notices.map((item) => (
                  <tr key={item.id} className="hover:bg-surface-light transition-colors">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleNoticeActive(item)}
                        className="inline-flex items-center gap-1.5 focus-ring rounded py-0.5 px-1 font-semibold text-xs"
                        title="Click to toggle active state"
                      >
                        {item.is_active ? (
                          <Badge variant="success" size="sm">Active</Badge>
                        ) : (
                          <Badge variant="neutral" size="sm">Inactive</Badge>
                        )}
                      </button>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Badge variant="brand" size="sm">{item.category}</Badge>
                    </td>
                    <td className="px-4 py-3 max-w-md">
                      <div className="flex items-start gap-3">
                        {item.image_path && (
                          <img
                            src={getNoticePublicUrl(item.image_path)}
                            alt={item.title}
                            className="w-12 h-12 object-cover rounded-md border border-border-subtle shrink-0"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-ink">{item.title}</div>
                          <div className="text-xs text-ink-muted line-clamp-2 mt-0.5">
                            {item.description}
                          </div>
                          <div className="flex flex-wrap items-center gap-3 mt-1.5">
                            {item.attachment_path && (
                              <a
                                href={getNoticePublicUrl(item.attachment_path)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent hover:underline"
                                title={item.attachment_name || 'Download PDF'}
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>{item.attachment_name || 'Download PDF'}</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                            {item.link_url && (
                              <a
                                href={item.link_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] text-brand hover:underline"
                              >
                                <span>External Link</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-ink-light">
                      {new Date(item.published_at).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-ink-light">
                      {item.expires_at ? new Date(item.expires_at).toLocaleDateString() : 'Permanent'}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditModal(item)}
                          className="text-brand hover:text-brand-dark"
                          aria-label={`Edit ${item.title}`}
                        >
                          <Edit className="w-4 h-4" />
                        </Button>

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeleteCandidate(item)}
                          className="text-status-error hover:bg-status-error-soft"
                          aria-label={`Delete ${item.title}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Add / Edit Notice Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingNotice ? 'Edit Notice' : 'Publish New Notice'}
        description="Enter circular title, details, and optional expiration date."
        size="lg"
      >
        <form onSubmit={handleSaveNotice} noValidate className="space-y-4">
          <Input
            id="notice-title"
            label="Notice Title"
            required
            placeholder="e.g. Schedule of B.Sc. Nursing Examination"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            error={formErrors.title}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              id="notice-category"
              label="Notice Category"
              required
              options={categoryOptions}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            />

            <Input
              id="notice-expires"
              label="Optional Expiry Date"
              type="date"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              helperText="Notice will stop showing publicly after this date"
            />
          </div>

          <Textarea
            id="notice-desc"
            label="Notice Body / Description"
            required
            rows={4}
            placeholder="Provide complete circular details, venue, time, or eligibility..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            error={formErrors.description}
          />

          <Input
            id="notice-link"
            label="External Document / Attachment URL (Optional)"
            type="url"
            placeholder="https://example.com/circular.pdf"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            helperText="Link to external web resource or portal"
          />

          {/* Optional Image Picker with Preview */}
          <div className="p-4 rounded-xl border border-border-subtle bg-surface-light space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <label className="text-xs sm:text-sm font-semibold text-ink flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-brand" />
                  <span>Notice Image / Banner (Optional)</span>
                </label>
                <p className="text-xs text-ink-muted">JPG, PNG, or WebP up to 2 MB</p>
              </div>
              <input
                ref={imageInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageChange}
                className="hidden"
                id="notice-image-input"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => imageInputRef.current?.click()}
                leftIcon={<Upload className="w-3.5 h-3.5" />}
              >
                {imagePreview ? 'Replace Image' : 'Select Image'}
              </Button>
            </div>

            {imageError && (
              <p className="text-xs text-status-error font-medium">{imageError}</p>
            )}

            {imagePreview && (
              <div className="relative inline-block border border-border-subtle rounded-lg overflow-hidden bg-surface p-1">
                <img
                  src={imagePreview}
                  alt="Notice preview"
                  className="max-h-36 max-w-full rounded object-contain"
                />
                <button
                  type="button"
                  onClick={() => {
                    setImageFile(null);
                    setImagePreview(null);
                    setRemoveImage(true);
                    if (imageInputRef.current) imageInputRef.current.value = '';
                  }}
                  className="absolute top-2 right-2 p-1 rounded-full bg-navy-dark/80 text-white hover:bg-red-600 transition-colors shadow"
                  title="Remove image"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* Optional PDF Attachment Picker with Name & Size */}
          <div className="p-4 rounded-xl border border-border-subtle bg-surface-light space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <label className="text-xs sm:text-sm font-semibold text-ink flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-brand" />
                  <span>PDF Document Attachment (Optional)</span>
                </label>
                <p className="text-xs text-ink-muted">Official circular PDF up to 5 MB (verified %PDF-)</p>
              </div>
              <input
                ref={pdfInputRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={handlePdfChange}
                className="hidden"
                id="notice-pdf-input"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => pdfInputRef.current?.click()}
                leftIcon={<Upload className="w-3.5 h-3.5" />}
              >
                {pdfFile || (!removePdf && existingAttachmentPath) ? 'Replace PDF' : 'Select PDF'}
              </Button>
            </div>

            {pdfError && (
              <p className="text-xs text-status-error font-medium">{pdfError}</p>
            )}

            {(pdfFile || (!removePdf && existingAttachmentPath)) && (
              <div className="flex items-center justify-between p-3 rounded-lg bg-surface border border-border-subtle text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="p-2 rounded bg-accent-soft text-accent shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="truncate">
                    <p className="font-semibold text-ink truncate">
                      {pdfFile ? pdfFile.name : existingAttachmentName || 'Attached Document.pdf'}
                    </p>
                    <p className="text-ink-light text-2xs">
                      {pdfFile
                        ? `${(pdfFile.size / (1024 * 1024)).toFixed(2)} MB`
                        : 'Existing attached PDF file'}
                    </p>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setPdfFile(null);
                    setRemovePdf(true);
                    if (pdfInputRef.current) pdfInputRef.current.value = '';
                  }}
                  className="text-status-error hover:bg-status-error/10 shrink-0 text-xs"
                >
                  Remove
                </Button>
              </div>
            )}
          </div>

          {/* Active Status Checkbox */}
          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="notice-active"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-4 h-4 text-brand rounded border-border-subtle focus-ring"
            />
            <label htmlFor="notice-active" className="text-sm font-semibold text-ink cursor-pointer">
              Notice is Active (Visible on Public Website & Ticker)
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-border-subtle">
            <Button variant="ghost" size="md" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="md" type="submit" isLoading={isSaving} disabled={isSaving}>
              {editingNotice ? 'Save Notice' : 'Publish Notice'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteCandidate)}
        onClose={() => setDeleteCandidate(null)}
        title="Confirm Notice Deletion"
        description="Are you sure you want to delete this notice? This action is permanent."
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-ink">
            Circular: <strong>{deleteCandidate?.title}</strong>
          </p>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-border-subtle">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDeleteCandidate(null)}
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
            >
              Confirm Delete
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
