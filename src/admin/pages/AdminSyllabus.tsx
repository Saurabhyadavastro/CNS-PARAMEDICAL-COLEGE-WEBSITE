import React, { useState, useEffect, useRef } from 'react';
import { 
  BookOpen, 
  Plus, 
  Edit, 
  Trash2, 
  RefreshCw, 
  ExternalLink, 
  AlertTriangle, 
  FileText,
  Upload,
  ArrowUpDown,
  GraduationCap
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { 
  fetchSyllabus, 
  saveSyllabus, 
  deleteSyllabus, 
  getSyllabusPublicUrl, 
  subscribeSyllabusChange, 
  SyllabusItem, 
  SyllabusCourse 
} from '../../lib/dataStore';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Skeleton } from '../../components/common/Skeleton';
import { useToast } from '../../components/ui/Toast';
import { SEO } from '../../components/common/SEO';

const COURSES: SyllabusCourse[] = ['ANM', 'GNM', 'B.Sc. Nursing'];

export const AdminSyllabus: React.FC = () => {
  const { addToast } = useToast();

  const [syllabusList, setSyllabusList] = useState<SyllabusItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Upload Form State
  const [course, setCourse] = useState<SyllabusCourse>('ANM');
  const [title, setTitle] = useState('');
  const [yearLabel, setYearLabel] = useState('');
  const [displayOrder, setDisplayOrder] = useState<number>(0);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Edit Modal State (Allow editing title, year label and display order)
  const [editingItem, setEditingItem] = useState<SyllabusItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editYearLabel, setEditYearLabel] = useState('');
  const [editDisplayOrder, setEditDisplayOrder] = useState<number>(0);
  const [editCourse, setEditCourse] = useState<SyllabusCourse>('ANM');
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [isUpdating, setIsUpdating] = useState(false);

  // Delete Confirmation Modal State
  const [deleteCandidate, setDeleteCandidate] = useState<SyllabusItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const data = await fetchSyllabus();
      setSyllabusList(data);
    } catch (err: any) {
      console.error('Fetch syllabus error:', err);
      addToast({
        type: 'error',
        title: 'Error Loading Syllabus',
        message: err?.message || 'Could not fetch syllabus records.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const unsubscribe = subscribeSyllabusChange(() => {
      loadData();
    });
    return unsubscribe;
  }, []);

  // PDF file change handler with magic bytes "%PDF-" verification
  const handlePdfChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const errs = { ...formErrors };
    delete errs.file;

    const file = e.target.files?.[0];
    if (!file) {
      setPdfFile(null);
      return;
    }

    // Verify MIME / extension
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      errs.file = 'Attachment must be a PDF document.';
      setFormErrors(errs);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    // Max 10 MB
    if (file.size > 10 * 1024 * 1024) {
      errs.file = `File size must be 10 MB or smaller. (Selected: ${(file.size / (1024 * 1024)).toFixed(2)} MB)`;
      setFormErrors(errs);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    // Magic bytes check for %PDF-
    try {
      const slice = file.slice(0, 5);
      const buffer = await slice.arrayBuffer();
      const header = new TextDecoder('ascii').decode(buffer);
      if (!header.startsWith('%PDF-')) {
        errs.file = 'Invalid PDF file. The file must be a genuine PDF document starting with "%PDF-".';
        setFormErrors(errs);
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }
    } catch (err) {
      errs.file = 'Failed to verify PDF header integrity.';
      setFormErrors(errs);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setPdfFile(file);
    setFormErrors(errs);
  };

  const validateUploadForm = () => {
    const errs: Record<string, string> = {};

    const trimmedTitle = title.trim();
    if (!trimmedTitle || trimmedTitle.length < 3) {
      errs.title = 'Title must be at least 3 characters long.';
    } else if (trimmedTitle.length > 150) {
      errs.title = 'Title cannot exceed 150 characters.';
    }

    if (!pdfFile) {
      errs.file = 'Please select a valid PDF syllabus document.';
    }

    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleUploadSyllabus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateUploadForm() || !pdfFile) {
      addToast({
        type: 'error',
        title: 'Validation Error',
        message: 'Please resolve form errors before uploading.',
      });
      return;
    }

    setIsUploading(true);

    // Compute course slug: anm, gnm, or bsc-nursing
    const courseSlug = course === 'ANM' ? 'anm' : course === 'GNM' ? 'gnm' : 'bsc-nursing';
    const randomUuid = crypto.randomUUID();
    const storagePath = `${courseSlug}/${randomUuid}.pdf`;

    try {
      // 1. Upload to public bucket syllabus-files
      const { error: uploadErr } = await supabase.storage
        .from('syllabus-files')
        .upload(storagePath, pdfFile, {
          upsert: false,
          contentType: 'application/pdf',
        });

      if (uploadErr) {
        throw new Error(`Storage upload failed: ${uploadErr.message}`);
      }

      // 2. Insert row into public.syllabus
      try {
        await saveSyllabus({
          course,
          title: title.trim(),
          year_label: yearLabel.trim() || null,
          display_order: Number.isFinite(Number(displayOrder)) ? Number(displayOrder) : 0,
          file_path: storagePath,
          file_name: pdfFile.name,
        });
      } catch (insertErr: any) {
        // If the insert fails, remove the uploaded file immediately
        console.error('Insert failed, rolling back uploaded storage file:', insertErr);
        try {
          await supabase.storage.from('syllabus-files').remove([storagePath]);
        } catch (cleanupErr) {
          console.warn('Storage cleanup rollback warning:', cleanupErr);
        }
        throw new Error(`Database insert failed: ${insertErr.message}`);
      }

      addToast({
        type: 'success',
        title: 'Syllabus Uploaded',
        message: `"${title}" has been successfully uploaded for ${course}.`,
      });

      // Reset form
      setTitle('');
      setYearLabel('');
      setDisplayOrder(0);
      setPdfFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setFormErrors({});

      await loadData();
    } catch (err: any) {
      console.error('Upload syllabus error:', err);
      addToast({
        type: 'error',
        title: 'Upload Failed',
        message: err?.message || 'Could not upload syllabus document.',
      });
    } finally {
      setIsUploading(false);
    }
  };

  const openEditModal = (item: SyllabusItem) => {
    setEditingItem(item);
    setEditTitle(item.title);
    setEditYearLabel(item.year_label || '');
    setEditDisplayOrder(item.display_order ?? 0);
    setEditCourse(item.course);
    setEditErrors({});
  };

  const handleUpdateSyllabus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;

    const trimmedTitle = editTitle.trim();
    if (!trimmedTitle || trimmedTitle.length < 3) {
      setEditErrors({ title: 'Title must be between 3 and 150 characters.' });
      return;
    }
    if (trimmedTitle.length > 150) {
      setEditErrors({ title: 'Title cannot exceed 150 characters.' });
      return;
    }

    setIsUpdating(true);
    try {
      await saveSyllabus(
        {
          course: editCourse,
          title: trimmedTitle,
          year_label: editYearLabel.trim() || null,
          display_order: Number.isFinite(Number(editDisplayOrder)) ? Number(editDisplayOrder) : 0,
          file_path: editingItem.file_path,
          file_name: editingItem.file_name,
        },
        editingItem.id
      );

      addToast({
        type: 'success',
        title: 'Syllabus Updated',
        message: `Changes saved for "${trimmedTitle}".`,
      });

      setEditingItem(null);
      await loadData();
    } catch (err: any) {
      console.error('Update syllabus error:', err);
      addToast({
        type: 'error',
        title: 'Update Failed',
        message: err?.message || 'Could not update syllabus details.',
      });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteCandidate) return;
    setIsDeleting(true);

    try {
      // remove the storage file first, then the row; handle partial failures with a clear message
      await deleteSyllabus(deleteCandidate.id, deleteCandidate.file_path);

      addToast({
        type: 'success',
        title: 'Syllabus Deleted',
        message: `"${deleteCandidate.title}" was permanently removed.`,
      });

      setDeleteCandidate(null);
      await loadData();
    } catch (err: any) {
      console.error('Delete syllabus error:', err);
      addToast({
        type: 'error',
        title: 'Deletion Failed',
        message: err?.message || 'Failed to remove syllabus record. Please verify permissions.',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  // Group syllabus by course
  const groupedSyllabus = COURSES.reduce<Record<SyllabusCourse, SyllabusItem[]>>(
    (acc, c) => {
      acc[c] = syllabusList
        .filter((item) => item.course === c)
        .sort((a, b) => {
          if ((a.display_order ?? 0) !== (b.display_order ?? 0)) {
            return (a.display_order ?? 0) - (b.display_order ?? 0);
          }
          return a.title.localeCompare(b.title);
        });
      return acc;
    },
    { ANM: [], GNM: [], 'B.Sc. Nursing': [] }
  );

  return (
    <div className="space-y-6">
      <SEO
        title="Manage Syllabus & Curriculum | Admin Console"
        description="Upload and organize course syllabus PDF documents for ANM, GNM, and B.Sc. Nursing."
      />

      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-surface p-6 rounded-xl border border-border-subtle shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-ink">
              Course Syllabus Management
            </h1>
            <Badge variant="brand" size="sm">{syllabusList.length} documents</Badge>
          </div>
          <p className="text-xs sm:text-sm text-ink-muted mt-1">
            Upload official PDF curriculum documents for ANM, GNM, and B.Sc. Nursing programs.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={loadData}
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
        >
          Refresh
        </Button>
      </div>

      {/* Upload Form Card */}
      <Card variant="surface-light" padding="lg" className="border-border-subtle shadow-sm">
        <div className="pb-4 mb-4 border-b border-border-subtle">
          <h2 className="text-base sm:text-lg font-bold text-ink flex items-center gap-2">
            <Upload className="w-5 h-5 text-brand" />
            <span>Upload New Course Syllabus</span>
          </h2>
          <p className="text-xs text-ink-muted mt-0.5">
            Add a curriculum document (PDF only, max 10 MB). Verified against official UPSMFAC / INC standards.
          </p>
        </div>

        <form onSubmit={handleUploadSyllabus} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Course Selector */}
            <Select
              id="syllabus-course"
              label="Select Course *"
              options={[
                { label: 'ANM (Auxiliary Nurse & Midwife - 2 Years)', value: 'ANM' },
                { label: 'GNM (General Nursing & Midwifery - 3 Years)', value: 'GNM' },
                { label: 'B.Sc. Nursing (Degree - 4 Years)', value: 'B.Sc. Nursing' },
              ]}
              value={course}
              onChange={(e) => setCourse(e.target.value as SyllabusCourse)}
              required
            />

            {/* Title Input */}
            <div className="md:col-span-2">
              <Input
                id="syllabus-title"
                label="Syllabus Title *"
                placeholder="e.g. 1st Year Anatomy, Physiology & Microbiology Curriculum"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                error={formErrors.title}
                helperText="3 to 150 characters descriptive title"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Optional Year Label */}
            <Input
              id="syllabus-year-label"
              label="Academic Year / Phase (Optional)"
              placeholder="e.g. 1st Year, 2nd Year, Complete Syllabus"
              value={yearLabel}
              onChange={(e) => setYearLabel(e.target.value)}
              helperText="Identifies which batch or year this syllabus covers"
            />

            {/* Display Order */}
            <Input
              id="syllabus-display-order"
              type="number"
              label="Display Order"
              placeholder="0"
              value={displayOrder.toString()}
              onChange={(e) => setDisplayOrder(parseInt(e.target.value, 10) || 0)}
              helperText="Lower numbers appear first"
              leftIcon={<ArrowUpDown className="w-3.5 h-3.5 text-ink-light" />}
            />
          </div>

          {/* PDF File Picker */}
          <div className="p-4 rounded-xl border border-dashed border-border-subtle bg-surface space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <label className="text-xs sm:text-sm font-semibold text-ink flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-brand" />
                  <span>Syllabus PDF File * (Max 10 MB)</span>
                </label>
                <p className="text-2xs text-ink-muted">
                  Must be a genuine PDF file starting with %PDF- header.
                </p>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={handlePdfChange}
                className="hidden"
                id="syllabus-pdf-input"
              />

              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                leftIcon={<Upload className="w-3.5 h-3.5" />}
              >
                {pdfFile ? 'Change PDF' : 'Choose PDF File'}
              </Button>
            </div>

            {formErrors.file && (
              <p className="text-xs text-status-error font-medium">{formErrors.file}</p>
            )}

            {pdfFile && (
              <div className="flex items-center justify-between p-3 rounded-lg bg-surface-light border border-border-subtle text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="p-2 rounded bg-brand-faint text-brand shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="truncate">
                    <p className="font-semibold text-ink truncate">{pdfFile.name}</p>
                    <p className="text-ink-light text-2xs">
                      {(pdfFile.size / (1024 * 1024)).toFixed(2)} MB · Verified PDF Document
                    </p>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setPdfFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className="text-status-error hover:bg-status-error/10 text-xs"
                >
                  Remove
                </Button>
              </div>
            )}
          </div>

          {/* Submit Button */}
          <div className="flex justify-end pt-2">
            <Button
              type="submit"
              variant="primary"
              size="md"
              isLoading={isUploading}
              disabled={isUploading}
              leftIcon={<Plus className="w-4 h-4" />}
            >
              Upload & Publish Syllabus
            </Button>
          </div>
        </form>
      </Card>

      {/* Grouped Syllabus Directory */}
      <div className="space-y-6">
        <h2 className="text-lg font-bold text-ink flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-brand" />
          <span>Curriculum Documents by Program</span>
        </h2>

        {isLoading ? (
          <div className="space-y-4">
            <Skeleton variant="card" className="h-28 w-full" />
            <Skeleton variant="card" className="h-28 w-full" />
            <Skeleton variant="card" className="h-28 w-full" />
          </div>
        ) : (
          COURSES.map((cName) => {
            const courseItems = groupedSyllabus[cName] || [];
            return (
              <div key={cName} className="space-y-3">
                {/* Course Header */}
                <div className="flex items-center justify-between bg-surface-muted/60 px-4 py-3 rounded-lg border border-border-subtle">
                  <div className="flex items-center gap-2.5">
                    <GraduationCap className="w-4 h-4 text-brand" />
                    <span className="font-bold text-ink text-sm sm:text-base">{cName} Program</span>
                    <Badge variant="brand" size="sm">{courseItems.length} documents</Badge>
                  </div>
                  <span className="text-2xs text-ink-light font-mono">
                    {cName === 'ANM' ? '2-Year Diploma' : cName === 'GNM' ? '3-Year Diploma' : '4-Year Degree'}
                  </span>
                </div>

                {courseItems.length === 0 ? (
                  <Card variant="default" padding="md" className="text-center py-6 text-ink-muted text-xs">
                    No syllabus documents uploaded yet for {cName}.
                  </Card>
                ) : (
                  <Card variant="default" padding="none" className="overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-border-subtle text-left text-xs sm:text-sm">
                        <thead className="bg-surface-light text-ink font-semibold uppercase text-xs">
                          <tr>
                            <th scope="col" className="px-4 py-3 w-16">Order</th>
                            <th scope="col" className="px-4 py-3">Syllabus Title</th>
                            <th scope="col" className="px-4 py-3 w-28">Year / Phase</th>
                            <th scope="col" className="px-4 py-3">Attached File</th>
                            <th scope="col" className="px-4 py-3 text-right w-44">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border-subtle text-ink">
                          {courseItems.map((item) => (
                            <tr key={item.id} className="hover:bg-surface-light transition-colors">
                              <td className="px-4 py-3 whitespace-nowrap font-mono text-ink-muted">
                                <Badge variant="neutral" size="sm">#{item.display_order ?? 0}</Badge>
                              </td>

                              <td className="px-4 py-3">
                                <div className="font-bold text-ink">{item.title}</div>
                              </td>

                              <td className="px-4 py-3 whitespace-nowrap">
                                {item.year_label ? (
                                  <Badge variant="brand" size="sm">{item.year_label}</Badge>
                                ) : (
                                  <span className="text-ink-muted">—</span>
                                )}
                              </td>

                              <td className="px-4 py-3">
                                <span className="text-xs font-mono text-ink-light truncate max-w-xs block">
                                  {item.file_name}
                                </span>
                              </td>

                              <td className="px-4 py-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <a
                                    href={getSyllabusPublicUrl(item.file_path)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:text-brand-dark px-2 py-1 rounded hover:bg-brand-faint focus-ring"
                                    title="Open PDF in a new tab"
                                  >
                                    <span>View</span>
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>

                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => openEditModal(item)}
                                    className="text-ink hover:text-brand"
                                    leftIcon={<Edit className="w-3.5 h-3.5" />}
                                  >
                                    Edit
                                  </Button>

                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setDeleteCandidate(item)}
                                    className="text-status-error hover:bg-status-error/10"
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
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Edit Modal (Allow editing title, year label and display order) */}
      <Modal
        isOpen={Boolean(editingItem)}
        onClose={() => setEditingItem(null)}
        title="Edit Syllabus Details"
        size="md"
      >
        {editingItem && (
          <form onSubmit={handleUpdateSyllabus} className="space-y-4">
            <Select
              id="edit-syllabus-course"
              label="Course Program"
              options={[
                { label: 'ANM', value: 'ANM' },
                { label: 'GNM', value: 'GNM' },
                { label: 'B.Sc. Nursing', value: 'B.Sc. Nursing' },
              ]}
              value={editCourse}
              onChange={(e) => setEditCourse(e.target.value as SyllabusCourse)}
              required
            />

            <Input
              id="edit-syllabus-title"
              label="Syllabus Title *"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              error={editErrors.title}
              helperText="3 to 150 characters"
              required
            />

            <Input
              id="edit-syllabus-year-label"
              label="Academic Year / Phase"
              value={editYearLabel}
              onChange={(e) => setEditYearLabel(e.target.value)}
              placeholder="e.g. 1st Year"
            />

            <Input
              id="edit-syllabus-display-order"
              type="number"
              label="Display Order"
              value={editDisplayOrder.toString()}
              onChange={(e) => setEditDisplayOrder(parseInt(e.target.value, 10) || 0)}
              leftIcon={<ArrowUpDown className="w-3.5 h-3.5 text-ink-light" />}
            />

            <div className="p-3 bg-surface-light rounded-lg border border-border-subtle text-xs text-ink-muted">
              <span>Attached File: </span>
              <span className="font-mono font-semibold text-ink">{editingItem.file_name}</span>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-border-subtle">
              <Button
                type="button"
                variant="ghost"
                size="md"
                onClick={() => setEditingItem(null)}
                disabled={isUpdating}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="md"
                isLoading={isUpdating}
                disabled={isUpdating}
              >
                Save Changes
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteCandidate)}
        onClose={() => setDeleteCandidate(null)}
        title="Delete Syllabus Document"
        size="sm"
      >
        {deleteCandidate && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-lg bg-status-error/10 border border-status-error/30 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-status-error shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <p className="font-bold text-status-error">Permanent Deletion Warning</p>
                <p className="text-ink">
                  Are you sure you want to permanently delete syllabus{' '}
                  <span className="font-bold">"{deleteCandidate.title}"</span> for {deleteCandidate.course}?
                </p>
                <p className="text-status-error font-medium">
                  This will remove the file from storage and delete the database row immediately.
                </p>
              </div>
            </div>

            <div className="p-3 bg-surface-light rounded-lg border border-border-subtle text-xs space-y-1">
              <div className="flex justify-between text-ink-muted">
                <span>File Name:</span>
                <span className="font-mono font-semibold text-ink truncate max-w-[200px]">
                  {deleteCandidate.file_name}
                </span>
              </div>
              <div className="flex justify-between text-ink-muted">
                <span>Program:</span>
                <span className="font-semibold text-ink">{deleteCandidate.course}</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-border-subtle">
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