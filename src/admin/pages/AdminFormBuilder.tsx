import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { 
  ArrowLeft, 
  Plus, 
  Trash2, 
  ChevronUp, 
  ChevronDown, 
  Save, 
  Send, 
  Eye, 
  AlertTriangle, 
  Calendar, 
  XCircle, 
  FileText, 
  AlertCircle
} from 'lucide-react';
import { 
  fetchFormWithFields, 
  saveFormWithFields, 
  checkSlugAvailable, 
  generateSlug, 
  isValidSlug, 
  isoToIstInput, 
  istInputToIso, 
  deleteFormAndAllFiles,
  FormStatus, 
  FormFieldType 
} from '../../lib/dataStore';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Skeleton } from '../../components/common/Skeleton';
import { useToast } from '../../components/ui/Toast';
import { SEO } from '../../components/common/SEO';

interface BuilderField {
  id: string;
  label: string;
  help_text: string;
  field_type: FormFieldType;
  required: boolean;
  options: string[];
  max_file_kb: number;
}

export const AdminFormBuilder: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { addToast } = useToast();

  const isEditMode = Boolean(id && id !== 'new');

  // Form Configuration State
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEditedManually, setSlugEditedManually] = useState(false);
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<FormStatus>('draft');
  const [opensAtInput, setOpensAtInput] = useState('');
  const [closesAtInput, setClosesAtInput] = useState('');
  const [fields, setFields] = useState<BuilderField[]>([]);

  // Metadata & Status
  const [responseCount, setResponseCount] = useState(0);
  const [isLoading, setIsLoading] = useState(isEditMode);
  const [isSaving, setIsSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState<'editor' | 'preview'>('editor');

  // Modal State for deleting field when responses exist
  const [deleteFieldConfirm, setDeleteFieldConfirm] = useState<string | null>(null);

  // Exact-title Form Deletion Modal State
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmTitle, setDeleteConfirmTitle] = useState('');
  const [isDeletingForm, setIsDeletingForm] = useState(false);

  const handleDeleteForm = async () => {
    if (!id || !isEditMode) return;
    if (deleteConfirmTitle.trim() !== title.trim()) {
      addToast({
        type: 'error',
        title: 'Title Mismatch',
        message: 'Please enter the exact form title to confirm deletion.',
      });
      return;
    }

    setIsDeletingForm(true);
    try {
      await deleteFormAndAllFiles(id);
      addToast({
        type: 'success',
        title: 'Form Deleted',
        message: `Form "${title}" and all associated responses and files have been permanently deleted.`,
      });
      navigate('/admin/forms');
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

  // Load existing form data if edit mode
  useEffect(() => {
    if (!isEditMode || !id) return;

    const loadForm = async () => {
      setIsLoading(true);
      try {
        const { form, responseCount: count } = await fetchFormWithFields(id);
        setTitle(form.title);
        setSlug(form.slug);
        setSlugEditedManually(true);
        setDescription(form.description || '');
        setStatus(form.status);
        setOpensAtInput(isoToIstInput(form.opens_at));
        setClosesAtInput(isoToIstInput(form.closes_at));
        setResponseCount(count);

        setFields(
          form.form_fields.map((f) => ({
            id: f.id,
            label: f.label,
            help_text: f.help_text || '',
            field_type: f.field_type,
            required: f.required,
            options: f.options && f.options.length > 0 ? f.options : ['Option 1', 'Option 2'],
            max_file_kb: f.max_file_kb || 2048,
          }))
        );
      } catch (err: any) {
        console.error('Error loading form for editing:', err);
        addToast({
          type: 'error',
          title: 'Load Error',
          message: err.message || 'Could not load form details.',
        });
        navigate('/admin/forms');
      } finally {
        setIsLoading(false);
      }
    };

    loadForm();
  }, [id, isEditMode, navigate, addToast]);

  // Auto-generate slug from title if user hasn't typed their own
  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newTitle = e.target.value;
    setTitle(newTitle);
    if (!slugEditedManually) {
      setSlug(generateSlug(newTitle));
    }
  };

  const handleSlugChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSlugEditedManually(true);
    setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
  };

  // Field Manipulation Handlers
  const handleAddField = () => {
    const newField: BuilderField = {
      id: crypto.randomUUID(),
      label: `Field ${fields.length + 1}`,
      help_text: '',
      field_type: 'text',
      required: false,
      options: ['Option 1', 'Option 2'],
      max_file_kb: 2048,
    };
    setFields([...fields, newField]);
  };

  const handleUpdateField = (index: number, updates: Partial<BuilderField>) => {
    setFields((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], ...updates };
      return next;
    });
  };

  const handleMoveField = (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === fields.length - 1) return;

    setFields((prev) => {
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      const next = [...prev];
      const temp = next[index];
      next[index] = next[targetIndex];
      next[targetIndex] = temp;
      return next;
    });
  };

  const handleRequestDeleteField = (fieldId: string) => {
    if (responseCount > 0) {
      setDeleteFieldConfirm(fieldId);
    } else {
      setFields((prev) => prev.filter((f) => f.id !== fieldId));
    }
  };

  const confirmDeleteField = () => {
    if (deleteFieldConfirm) {
      setFields((prev) => prev.filter((f) => f.id !== deleteFieldConfirm));
      setDeleteFieldConfirm(null);
    }
  };

  // Dropdown Option Handlers
  const handleAddOption = (fieldIndex: number) => {
    const field = fields[fieldIndex];
    if (field.options.length >= 50) {
      addToast({
        type: 'warning',
        title: 'Option Limit',
        message: 'Dropdown fields allow a maximum of 50 options.',
      });
      return;
    }
    const newOptions = [...field.options, `Option ${field.options.length + 1}`];
    handleUpdateField(fieldIndex, { options: newOptions });
  };

  const handleUpdateOption = (fieldIndex: number, optIndex: number, val: string) => {
    const field = fields[fieldIndex];
    const newOptions = [...field.options];
    newOptions[optIndex] = val;
    handleUpdateField(fieldIndex, { options: newOptions });
  };

  const handleRemoveOption = (fieldIndex: number, optIndex: number) => {
    const field = fields[fieldIndex];
    if (field.options.length <= 2) {
      addToast({
        type: 'warning',
        title: 'Minimum Options',
        message: 'Dropdown fields require at least 2 options.',
      });
      return;
    }
    const newOptions = field.options.filter((_, i) => i !== optIndex);
    handleUpdateField(fieldIndex, { options: newOptions });
  };

  // Form Validation
  const validate = async (): Promise<boolean> => {
    const errs: Record<string, string> = {};

    if (!title.trim()) {
      errs.title = 'Form title is required.';
    } else if (title.trim().length < 3) {
      errs.title = 'Form title must be at least 3 characters.';
    }

    const cleanSlug = slug.trim();
    if (!cleanSlug) {
      errs.slug = 'Slug is required.';
    } else if (!isValidSlug(cleanSlug)) {
      errs.slug = 'Slug may only contain lowercase letters (a-z), numbers (0-9), and hyphens (-).';
    } else {
      const isAvailable = await checkSlugAvailable(cleanSlug, isEditMode ? id : undefined);
      if (!isAvailable) {
        errs.slug = `Slug "${cleanSlug}" is already taken by another form. Please choose another unique slug.`;
      }
    }

    const opensIso = istInputToIso(opensAtInput);
    const closesIso = istInputToIso(closesAtInput);

    if (opensIso && closesIso) {
      if (new Date(closesIso).getTime() <= new Date(opensIso).getTime()) {
        errs.dates = 'Closes at date must be after Opens at date.';
      }
    }

    // Validate fields
    for (let i = 0; i < fields.length; i++) {
      const f = fields[i];
      if (!f.label.trim()) {
        errs[`field_${i}_label`] = `Field #${i + 1} requires a question label.`;
      }

      if (f.field_type === 'dropdown') {
        if (!f.options || f.options.length < 2) {
          errs[`field_${i}_options`] = `Dropdown "${f.label || `Field #${i + 1}`}" requires at least 2 options.`;
        } else {
          // Check for empty or duplicate options
          const trimmed = f.options.map((o) => o.trim());
          if (trimmed.some((o) => !o)) {
            errs[`field_${i}_options`] = `Dropdown "${f.label || `Field #${i + 1}`}" contains empty options.`;
          } else {
            const set = new Set(trimmed);
            if (set.size !== trimmed.length) {
              errs[`field_${i}_options`] = `Dropdown "${f.label || `Field #${i + 1}`}" contains duplicate options.`;
            }
          }
        }
      }

      if (f.field_type === 'image' || f.field_type === 'pdf') {
        const kb = Number(f.max_file_kb);
        if (!kb || kb < 10 || kb > 2048) {
          errs[`field_${i}_size`] = `File size for "${f.label || `Field #${i + 1}`}" must be between 10 KB and 2048 KB (2 MB).`;
        }
      }
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSave = async (overrideStatus?: FormStatus) => {
    const targetStatus = overrideStatus || status;

    if (targetStatus === 'open' && fields.length === 0) {
      addToast({
        type: 'error',
        title: 'Cannot Publish',
        message: 'A form must have at least one question field before it can be published.',
      });
      return;
    }

    const isValid = await validate();
    if (!isValid) {
      addToast({
        type: 'error',
        title: 'Validation Errors',
        message: 'Please review and fix the highlighted form configuration errors.',
      });
      return;
    }

    setIsSaving(true);
    try {
      const opensIso = istInputToIso(opensAtInput);
      const closesIso = istInputToIso(closesAtInput);

      const formPayload = {
        title: title.trim(),
        slug: slug.trim(),
        description: description.trim() || null,
        status: targetStatus,
        opens_at: opensIso,
        closes_at: closesIso,
      };

      const fieldsPayload = fields.map((f, idx) => ({
        id: f.id,
        label: f.label.trim(),
        help_text: f.help_text?.trim() || null,
        field_type: f.field_type,
        required: f.required,
        options: f.field_type === 'dropdown' ? f.options.map((o) => o.trim()) : null,
        max_file_kb: f.field_type === 'image' || f.field_type === 'pdf' ? Number(f.max_file_kb) : null,
        position: idx + 1,
      }));

      const saved = await saveFormWithFields(formPayload, fieldsPayload, isEditMode ? id : undefined);

      addToast({
        type: 'success',
        title: targetStatus === 'open' ? 'Form Published' : 'Form Saved',
        message: `Form "${saved.title}" has been saved successfully.`,
      });

      navigate('/admin/forms');
    } catch (err: any) {
      console.error('Error saving form:', err);
      addToast({
        type: 'error',
        title: 'Save Failed',
        message: err.message || 'Could not save form in database.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64 rounded" />
        <Card variant="default" padding="lg" className="space-y-4">
          <Skeleton className="h-6 w-1/3 rounded" />
          <Skeleton className="h-10 w-full rounded" />
          <Skeleton className="h-20 w-full rounded" />
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <SEO
        title={isEditMode ? `Edit Form: ${title || 'Custom Form'}` : 'Create New Form'}
        description="Dynamic form builder for C.N.S. Paramedical and Nursing College administration."
      />

      {/* Top Breadcrumb and Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border-subtle">
        <div className="flex items-center gap-3">
          <Link to="/admin/forms">
            <Button variant="ghost" size="sm" leftIcon={<ArrowLeft className="w-4 h-4" />}>
              All Forms
            </Button>
          </Link>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-navy">
              {isEditMode ? `Edit Form: ${title || 'Untitled'}` : 'Create New Form'}
            </h1>
            <p className="text-2xs sm:text-xs text-ink-muted">
              {isEditMode
                ? `Response submissions recorded: ${responseCount}`
                : 'Configure form settings, questions, file upload rules, and scheduling.'}
            </p>
          </div>
        </div>

        {/* View mode toggle (Editor vs Preview on mobile/tablet) */}
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-border bg-surface-light p-1">
            <button
              type="button"
              onClick={() => setActiveTab('editor')}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                activeTab === 'editor' ? 'bg-white shadow-xs text-brand' : 'text-ink-muted hover:text-ink'
              }`}
            >
              Form Editor
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('preview')}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 ${
                activeTab === 'preview' ? 'bg-white shadow-xs text-brand' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Live Preview</span>
            </button>
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => handleSave()}
            isLoading={isSaving}
            leftIcon={<Save className="w-3.5 h-3.5" />}
          >
            {status === 'open' ? 'Save Changes' : 'Save Draft'}
          </Button>

          {status !== 'open' && (
            <Button
              type="button"
              variant="accent"
              size="sm"
              onClick={() => handleSave('open')}
              isLoading={isSaving}
              leftIcon={<Send className="w-3.5 h-3.5" />}
            >
              Publish Form
            </Button>
          )}

          {isEditMode && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setShowDeleteModal(true);
                setDeleteConfirmTitle('');
              }}
              title="Delete form and all responses"
              className="text-status-error hover:bg-status-error-soft text-xs"
              leftIcon={<Trash2 className="w-3.5 h-3.5" />}
            >
              Delete Form
            </Button>
          )}
        </div>
      </div>

      {/* Main Grid: Left Editor & Right Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: FORM SETTINGS & FIELD EDITOR */}
        <div className={`space-y-6 ${activeTab === 'editor' ? 'block' : 'hidden lg:block'} lg:col-span-7 xl:col-span-8`}>
          {/* General Form Configuration */}
          <Card variant="default" padding="lg" className="space-y-4">
            <h2 className="text-base font-bold text-navy flex items-center gap-2">
              <FileText className="w-4 h-4 text-brand" />
              <span>General Settings & URL</span>
            </h2>

            {/* Title */}
            <div>
              <label htmlFor="form-title" className="block text-xs font-bold text-ink mb-1">
                Form Title <span className="text-status-error">*</span>
              </label>
              <input
                type="text"
                id="form-title"
                value={title}
                onChange={handleTitleChange}
                placeholder="e.g. Annual Sports Meet 2026 Registration"
                className="w-full text-sm p-2.5 rounded-lg border border-border bg-surface text-ink focus-ring font-medium"
              />
              {errors.title && <p className="text-xs text-status-error mt-1">{errors.title}</p>}
            </div>

            {/* Slug URL */}
            <div>
              <label htmlFor="form-slug" className="block text-xs font-bold text-ink mb-1">
                Public URL Slug <span className="text-status-error">*</span>
              </label>
              <div className="flex items-center rounded-lg border border-border bg-surface-light overflow-hidden focus-within:ring-2 focus-within:ring-brand">
                <span className="text-xs text-ink-muted px-3 py-2 select-none border-r border-border font-mono">
                  /forms/
                </span>
                <input
                  type="text"
                  id="form-slug"
                  value={slug}
                  onChange={handleSlugChange}
                  placeholder="annual-sports-meet-2026"
                  className="w-full text-xs font-mono p-2 bg-surface text-ink focus:outline-none"
                />
              </div>
              <p className="text-3xs text-ink-muted mt-1">
                Lowercase letters, numbers, and hyphens only (e.g. <span className="font-mono">anm-scholarship-survey</span>).
              </p>
              {errors.slug && <p className="text-xs text-status-error mt-1">{errors.slug}</p>}
            </div>

            {/* Description */}
            <div>
              <label htmlFor="form-desc" className="block text-xs font-bold text-ink mb-1">
                Form Description (Optional)
              </label>
              <textarea
                id="form-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Explain the purpose of this form, eligibility, or required documentation..."
                className="w-full text-xs p-2.5 rounded-lg border border-border bg-surface text-ink focus-ring"
              />
            </div>

            {/* Status & Timing Controls */}
            <div className="pt-3 border-t border-border-subtle grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-ink mb-1.5">
                  Initial Form Status
                </label>
                <div className="flex items-center gap-1">
                  {(['draft', 'open', 'paused'] as FormStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatus(st)}
                      className={`flex-1 py-1.5 text-xs font-semibold rounded capitalize border transition-all ${
                        status === st
                          ? 'bg-brand text-white border-brand shadow-xs'
                          : 'bg-surface text-ink border-border hover:bg-surface-light'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {/* Opens At */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="form-opens-at" className="text-2xs font-bold text-ink flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-brand" />
                    <span>Opens at (IST)</span>
                  </label>
                  {opensAtInput && (
                    <button
                      type="button"
                      onClick={() => setOpensAtInput('')}
                      className="text-3xs text-status-error hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <input
                  type="datetime-local"
                  id="form-opens-at"
                  value={opensAtInput}
                  onChange={(e) => setOpensAtInput(e.target.value)}
                  className="w-full text-xs font-mono p-1.5 rounded border border-border bg-surface text-ink focus-ring"
                />
              </div>

              {/* Closes At */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="form-closes-at" className="text-2xs font-bold text-ink flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-brand" />
                    <span>Closes at (IST)</span>
                  </label>
                  {closesAtInput && (
                    <button
                      type="button"
                      onClick={() => setClosesAtInput('')}
                      className="text-3xs text-status-error hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <input
                  type="datetime-local"
                  id="form-closes-at"
                  value={closesAtInput}
                  onChange={(e) => setClosesAtInput(e.target.value)}
                  className="w-full text-xs font-mono p-1.5 rounded border border-border bg-surface text-ink focus-ring"
                />
              </div>
            </div>

            {errors.dates && (
              <div className="p-2.5 rounded bg-status-error/10 border border-status-error/30 text-status-error text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errors.dates}</span>
              </div>
            )}
          </Card>

          {/* FIELD BUILDER SECTION */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-navy flex items-center gap-2">
                  <span>Questions & Fields</span>
                  <Badge variant="navy" size="sm">
                    {fields.length} {fields.length === 1 ? 'Field' : 'Fields'}
                  </Badge>
                </h2>
                <p className="text-xs text-ink-muted">
                  Drag or use the Move buttons to set the order of questions.
                </p>
              </div>

              <Button
                type="button"
                variant="accent"
                size="sm"
                onClick={handleAddField}
                leftIcon={<Plus className="w-4 h-4" />}
              >
                Add Field
              </Button>
            </div>

            {/* Field Cards */}
            {fields.length === 0 ? (
              <Card variant="surface-light" padding="lg" className="text-center py-10 border-dashed">
                <FileText className="w-10 h-10 text-ink-light mx-auto mb-2 opacity-50" />
                <h3 className="text-sm font-bold text-ink">No fields added yet</h3>
                <p className="text-xs text-ink-muted max-w-sm mx-auto mt-1 mb-4">
                  Add text questions, number inputs, dropdown selections, or file upload fields for applicant documents.
                </p>
                <Button variant="secondary" size="sm" onClick={handleAddField} leftIcon={<Plus className="w-4 h-4" />}>
                  Add Your First Field
                </Button>
              </Card>
            ) : (
              <div className="space-y-4">
                {fields.map((field, idx) => {
                  const hasResponses = responseCount > 0;
                  const labelErr = errors[`field_${idx}_label`];
                  const optionsErr = errors[`field_${idx}_options`];
                  const sizeErr = errors[`field_${idx}_size`];

                  return (
                    <Card
                      key={field.id}
                      variant="default"
                      padding="md"
                      className="border border-border-subtle shadow-xs space-y-3 relative group"
                    >
                      {/* Field Card Header */}
                      <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-border-subtle">
                        <div className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-full bg-brand-faint text-brand font-mono font-bold text-xs flex items-center justify-center">
                            {idx + 1}
                          </span>
                          <span className="font-bold text-xs text-ink">
                            {field.label || `Question #${idx + 1}`}
                          </span>
                          {field.required && (
                            <span className="text-status-error text-xs font-bold" title="Required field">*</span>
                          )}
                        </div>

                        {/* Reorder and Delete Controls */}
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveField(idx, 'up')}
                            aria-label={`Move field ${idx + 1} up`}
                            className="p-1 rounded text-ink-muted hover:text-brand hover:bg-surface-light disabled:opacity-30 disabled:pointer-events-none"
                          >
                            <ChevronUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === fields.length - 1}
                            onClick={() => handleMoveField(idx, 'down')}
                            aria-label={`Move field ${idx + 1} down`}
                            className="p-1 rounded text-ink-muted hover:text-brand hover:bg-surface-light disabled:opacity-30 disabled:pointer-events-none"
                          >
                            <ChevronDown className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRequestDeleteField(field.id)}
                            aria-label={`Delete field ${idx + 1}`}
                            className="p-1 rounded text-status-error hover:bg-status-error-soft ml-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Field Inputs */}
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                        {/* Label */}
                        <div className="md:col-span-7">
                          <label className="block text-2xs font-bold text-ink mb-1">
                            Question Label <span className="text-status-error">*</span>
                          </label>
                          <input
                            type="text"
                            value={field.label}
                            onChange={(e) => handleUpdateField(idx, { label: e.target.value })}
                            placeholder="e.g. Full Name / Highest Qualification"
                            className="w-full text-xs p-2 rounded border border-border bg-surface text-ink focus-ring"
                          />
                          {labelErr && <p className="text-3xs text-status-error mt-0.5">{labelErr}</p>}
                        </div>

                        {/* Field Type */}
                        <div className="md:col-span-5">
                          <label className="block text-2xs font-bold text-ink mb-1">
                            Field Type
                          </label>
                          <select
                            value={field.field_type}
                            disabled={hasResponses}
                            onChange={(e) =>
                              handleUpdateField(idx, { field_type: e.target.value as FormFieldType })
                            }
                            className="w-full text-xs p-2 rounded border border-border bg-surface text-ink focus-ring disabled:bg-surface-light disabled:text-ink-muted cursor-pointer"
                          >
                            <option value="text">Text (Single Line)</option>
                            <option value="textarea">Long Text (Paragraph)</option>
                            <option value="number">Number</option>
                            <option value="date">Date</option>
                            <option value="dropdown">Dropdown Selection</option>
                            <option value="image">Image Attachment (JPG/PNG)</option>
                            <option value="pdf">PDF Document</option>
                          </select>
                          {hasResponses && (
                            <p className="text-3xs text-ink-light mt-0.5">
                              Type locked: responses already submitted.
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Help Text & Required Toggle */}
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                        <div className="md:col-span-9">
                          <label className="block text-2xs font-bold text-ink mb-1">
                            Help Text / Instructions (Optional)
                          </label>
                          <input
                            type="text"
                            value={field.help_text}
                            onChange={(e) => handleUpdateField(idx, { help_text: e.target.value })}
                            placeholder="e.g. As recorded in your matriculation certificate"
                            className="w-full text-xs p-1.5 rounded border border-border bg-surface text-ink focus-ring"
                          />
                        </div>

                        {/* Required Switch */}
                        <div className="md:col-span-3 flex items-center md:justify-end pt-3 md:pt-0">
                          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={field.required}
                              onChange={(e) => handleUpdateField(idx, { required: e.target.checked })}
                              className="w-4 h-4 rounded text-brand focus-ring"
                            />
                            <span className="text-xs font-semibold text-ink">
                              {field.required ? 'Mandatory *' : 'Optional'}
                            </span>
                          </label>
                        </div>
                      </div>

                      {/* Dropdown Options Editor */}
                      {field.field_type === 'dropdown' && (
                        <div className="p-3 rounded-lg bg-surface-light border border-border-subtle space-y-2 mt-2">
                          <div className="flex items-center justify-between">
                            <label className="text-2xs font-bold text-ink uppercase tracking-wider">
                              Dropdown Choices (At least 2, max 50)
                            </label>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleAddOption(idx)}
                              className="text-2xs h-auto py-1 px-2 text-brand"
                              leftIcon={<Plus className="w-3 h-3" />}
                            >
                              Add Choice
                            </Button>
                          </div>

                          <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                            {field.options.map((opt, optIdx) => (
                              <div key={optIdx} className="flex items-center gap-2">
                                <span className="text-2xs font-mono text-ink-muted w-4 text-right">
                                  {optIdx + 1}.
                                </span>
                                <input
                                  type="text"
                                  value={opt}
                                  onChange={(e) => handleUpdateOption(idx, optIdx, e.target.value)}
                                  placeholder={`Option ${optIdx + 1}`}
                                  className="flex-1 text-xs p-1.5 rounded border border-border bg-surface text-ink focus-ring"
                                />
                                <button
                                  type="button"
                                  disabled={field.options.length <= 2}
                                  onClick={() => handleRemoveOption(idx, optIdx)}
                                  className="p-1 rounded text-ink-muted hover:text-status-error disabled:opacity-20"
                                  title="Remove option"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                          {optionsErr && <p className="text-3xs text-status-error">{optionsErr}</p>}
                        </div>
                      )}

                      {/* File Upload Rules (Image / PDF) */}
                      {(field.field_type === 'image' || field.field_type === 'pdf') && (
                        <div className="p-3 rounded-lg bg-surface-light border border-border-subtle mt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                          <div>
                            <span className="font-bold text-ink text-2xs block">
                              Allowed File Types:
                            </span>
                            <span className="text-3xs text-ink-muted">
                              {field.field_type === 'image'
                                ? 'Image: JPG, JPEG, PNG only.'
                                : 'PDF: Genuine PDF document starting with "%PDF-".'}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <label className="text-2xs font-bold text-ink whitespace-nowrap">
                              Max File Size (KB):
                            </label>
                            <input
                              type="number"
                              min={10}
                              max={2048}
                              step={10}
                              value={field.max_file_kb}
                              onChange={(e) =>
                                handleUpdateField(idx, { max_file_kb: Number(e.target.value) })
                              }
                              className="w-24 text-xs font-mono p-1 rounded border border-border bg-surface text-ink focus-ring"
                            />
                            <span className="text-3xs text-ink-light whitespace-nowrap">
                              ≈ {(Number(field.max_file_kb) / 1024).toFixed(2)} MB
                            </span>
                          </div>
                          {sizeErr && <p className="text-3xs text-status-error sm:col-span-2">{sizeErr}</p>}
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: LIVE INTERACTIVE PREVIEW PANEL */}
        <div
          className={`lg:col-span-5 xl:col-span-4 ${
            activeTab === 'preview' ? 'block' : 'hidden lg:block'
          } sticky top-20`}
        >
          <div className="rounded-xl border-2 border-brand/40 bg-surface shadow-card overflow-hidden">
            {/* Preview Banner */}
            <div className="bg-navy-dark text-white px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-accent" />
                <span className="text-xs font-bold tracking-wider uppercase">Student View Preview</span>
              </div>
              <Badge variant="accent" size="sm">
                Live
              </Badge>
            </div>

            {/* Simulated Student Form */}
            <div className="p-4 sm:p-6 space-y-5 max-h-[80vh] overflow-y-auto">
              <div className="border-b border-border-subtle pb-3">
                <h3 className="text-lg font-extrabold text-navy">
                  {title || 'Untitled Custom Form'}
                </h3>
                {description && (
                  <p className="text-xs text-ink-muted mt-1 leading-relaxed whitespace-pre-line">
                    {description}
                  </p>
                )}
              </div>

              {fields.length === 0 ? (
                <div className="py-8 text-center text-xs text-ink-muted">
                  Questions will appear here as you add them in the editor.
                </div>
              ) : (
                <div className="space-y-4">
                  {fields.map((f, i) => (
                    <div key={f.id} className="space-y-1">
                      <label className="block text-xs font-bold text-ink">
                        {f.label || `Field ${i + 1}`}
                        {f.required && <span className="text-status-error ml-1">*</span>}
                      </label>

                      {f.help_text && (
                        <p className="text-3xs text-ink-light">{f.help_text}</p>
                      )}

                      {/* Simulated input depending on field type */}
                      {f.field_type === 'text' && (
                        <input
                          type="text"
                          disabled
                          placeholder="Short answer text"
                          className="w-full text-xs p-2 rounded border border-border bg-surface-light text-ink-muted"
                        />
                      )}

                      {f.field_type === 'textarea' && (
                        <textarea
                          rows={2}
                          disabled
                          placeholder="Long answer text"
                          className="w-full text-xs p-2 rounded border border-border bg-surface-light text-ink-muted"
                        />
                      )}

                      {f.field_type === 'number' && (
                        <input
                          type="number"
                          disabled
                          placeholder="Numeric value"
                          className="w-full text-xs p-2 rounded border border-border bg-surface-light text-ink-muted"
                        />
                      )}

                      {f.field_type === 'date' && (
                        <input
                          type="date"
                          disabled
                          className="w-full text-xs p-2 rounded border border-border bg-surface-light text-ink-muted"
                        />
                      )}

                      {f.field_type === 'dropdown' && (
                        <select
                          disabled
                          className="w-full text-xs p-2 rounded border border-border bg-surface-light text-ink-muted"
                        >
                          <option value="">-- Choose an option --</option>
                          {f.options.map((opt, oIdx) => (
                            <option key={oIdx} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      )}

                      {(f.field_type === 'image' || f.field_type === 'pdf') && (
                        <div className="p-3 rounded border border-dashed border-border bg-surface-light text-center space-y-1">
                          <span className="text-2xs font-semibold text-brand block">
                            {f.field_type === 'image' ? 'Upload Image (JPG/PNG)' : 'Upload PDF Document'}
                          </span>
                          <span className="text-3xs text-ink-light block">
                            Max allowed: {f.max_file_kb} KB (≈ {(Number(f.max_file_kb) / 1024).toFixed(2)} MB)
                          </span>
                        </div>
                      )}
                    </div>
                  ))}

                  <div className="pt-2">
                    <button
                      type="button"
                      disabled
                      className="w-full py-2 rounded-md text-xs font-bold bg-accent text-navy opacity-80 cursor-not-allowed"
                    >
                      Submit Response (Preview Mode)
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Warning Modal when deleting a field on a form that already has responses */}
      {deleteFieldConfirm && (
        <Modal
          isOpen={true}
          onClose={() => setDeleteFieldConfirm(null)}
          title="Confirm Field Removal"
          size="sm"
        >
          <div className="space-y-4">
            <div className="flex items-start gap-3 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-900 text-xs">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Caution: Form already has {responseCount} submitted response(s).</p>
                <p className="mt-1 text-ink-muted leading-relaxed">
                  Removing this question will prevent new applicants from answering it. Existing submitted answers retain the question label in their response snapshot.
                </p>
              </div>
            </div>

            <p className="text-xs text-ink font-medium">
              Are you sure you want to permanently remove this field?
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button variant="secondary" size="sm" onClick={() => setDeleteFieldConfirm(null)}>
                Cancel
              </Button>
              <Button variant="danger" size="sm" onClick={confirmDeleteField}>
                Yes, Remove Field
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Exact-title Delete Confirmation Modal */}
      {isEditMode && (
        <Modal
          isOpen={showDeleteModal}
          onClose={() => {
            if (!isDeletingForm) {
              setShowDeleteModal(false);
              setDeleteConfirmTitle('');
            }
          }}
          title={`Delete "${title}"?`}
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
                <li>Every submitted applicant response snapshot ({responseCount} total submissions)</li>
                <li>All uploaded applicant documents and images from private cloud storage</li>
              </ul>
            </div>

            {/* Suggestion to Pause */}
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-900">
              <p className="font-semibold flex items-center gap-1.5">
                <span>💡 Safer Alternative: Consider Pausing Instead</span>
              </p>
              <p className="text-2xs text-amber-800 mt-1">
                If you only want to stop receiving new responses, set the form status to <strong>Paused</strong> instead of deleting it. Pausing prevents public submissions while keeping all past data and uploaded documents safe.
              </p>
            </div>

            {/* Exact Title Confirmation Input */}
            <div>
              <label htmlFor="confirm-builder-form-title" className="block text-xs font-bold text-ink mb-1.5">
                To confirm, type the exact form title: <span className="font-mono text-brand select-all">"{title}"</span>
              </label>
              <input
                type="text"
                id="confirm-builder-form-title"
                value={deleteConfirmTitle}
                onChange={(e) => setDeleteConfirmTitle(e.target.value)}
                placeholder={title}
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
                  setShowDeleteModal(false);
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
                disabled={deleteConfirmTitle.trim() !== title.trim()}
                onClick={handleDeleteForm}
                leftIcon={<Trash2 className="w-3.5 h-3.5" />}
              >
                Permanently Delete Form
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
export default AdminFormBuilder;
