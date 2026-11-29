import React, { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { 
  Upload, 
  CheckCircle2, 
  AlertCircle, 
  Home, 
  Lock, 
  ArrowRight, 
  Copy
} from 'lucide-react';
import { useAdminAuth } from '../admin/AdminAuthContext';
import { 
  fetchPublicFormBySlug, 
  checkIsFormOpen, 
  uploadFormFieldFile, 
  insertFormResponse, 
  FormWithFields, 
  FormFieldItem, 
  FormResponseAnswerSnapshot 
} from '../lib/dataStore';
import { Section } from '../components/ui/Section';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/common/Skeleton';
import { useToast } from '../components/ui/Toast';
import { SEO } from '../components/common/SEO';

export const PublicForm: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const { isAdmin } = useAdminAuth();
  const { addToast } = useToast();

  const [form, setForm] = useState<FormWithFields | null>(null);
  const [isOpenRightNow, setIsOpenRightNow] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState(true);

  // Form input answers keyed by fieldId
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [fileValues, setFileValues] = useState<Record<string, File>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Submission State
  const [honeypot, setHoneypot] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  const formRef = useRef<HTMLFormElement>(null);

  const loadForm = async () => {
    if (!slug) return;
    setIsLoading(true);
    setSubmitError(null);
    try {
      const data = await fetchPublicFormBySlug(slug);
      if (data) {
        setForm(data);
        const open = await checkIsFormOpen(data.id);
        setIsOpenRightNow(open);
      } else {
        setForm(null);
      }
    } catch (err: any) {
      console.error('Error loading public form:', err);
      setForm(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadForm();
  }, [slug]);

  // Input change handler
  const handleInputChange = (fieldId: string, val: any) => {
    setAnswers((prev) => ({ ...prev, [fieldId]: val }));
    if (fieldErrors[fieldId]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[fieldId];
        return next;
      });
    }
  };

  // File change handler
  const handleFileChange = async (field: FormFieldItem, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const fieldId = field.id;

    if (!file) {
      setFileValues((prev) => {
        const next = { ...prev };
        delete next[fieldId];
        return next;
      });
      return;
    }

    // 1. Size Validation
    const maxKb = field.max_file_kb || 2048;
    const maxBytes = maxKb * 1024;
    if (file.size > maxBytes) {
      setFieldErrors((prev) => ({
        ...prev,
        [fieldId]: `File size exceeds the limit of ${maxKb} KB (${(maxKb / 1024).toFixed(2)} MB).`,
      }));
      e.target.value = '';
      return;
    }

    // 2. Type Validation
    if (field.field_type === 'image') {
      const isImg = file.type.startsWith('image/') || /\.(jpe?g|png)$/i.test(file.name);
      if (!isImg) {
        setFieldErrors((prev) => ({
          ...prev,
          [fieldId]: 'Image files must be in JPG, JPEG, or PNG format.',
        }));
        e.target.value = '';
        return;
      }
    }

    if (field.field_type === 'pdf') {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      if (!isPdf) {
        setFieldErrors((prev) => ({
          ...prev,
          [fieldId]: 'Document must be a valid PDF file.',
        }));
        e.target.value = '';
        return;
      }

      // Check %PDF- header
      try {
        const slice = file.slice(0, 5);
        const buffer = await slice.arrayBuffer();
        const header = new TextDecoder('ascii').decode(buffer);
        if (!header.startsWith('%PDF-')) {
          setFieldErrors((prev) => ({
            ...prev,
            [fieldId]: 'Invalid PDF document. File must start with "%PDF-".',
          }));
          e.target.value = '';
          return;
        }
      } catch (checkErr) {
        setFieldErrors((prev) => ({
          ...prev,
          [fieldId]: 'Could not verify PDF file header integrity.',
        }));
        e.target.value = '';
        return;
      }
    }

    // Clear error & store file
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[fieldId];
      return next;
    });
    setFileValues((prev) => ({ ...prev, [fieldId]: file }));
  };

  const validateForm = (): boolean => {
    if (!form) return false;
    const errs: Record<string, string> = {};

    for (const field of form.form_fields) {
      const val = answers[field.id];
      const fileVal = fileValues[field.id];

      if (field.required) {
        if (field.field_type === 'image' || field.field_type === 'pdf') {
          if (!fileVal) {
            errs[field.id] = `Please select a ${field.field_type === 'image' ? 'photo' : 'document'} for "${field.label}".`;
          }
        } else if (val === undefined || val === null || String(val).trim() === '') {
          errs[field.id] = `"${field.label}" is a required field.`;
        }
      }

      if (field.field_type === 'number' && val !== undefined && val !== null && String(val).trim() !== '') {
        if (isNaN(Number(val))) {
          errs[field.id] = `Please enter a valid numeric value for "${field.label}".`;
        }
      }
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;

    // Honeypot check
    if (honeypot.trim()) {
      setSubmittedRef('FORM-BOTBLCK');
      return;
    }

    if (!validateForm()) {
      addToast({
        type: 'error',
        title: 'Validation Error',
        message: 'Please complete all required fields correctly before submitting.',
      });
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    setUploadStatus('Preparing submission...');

    const responseId = crypto.randomUUID();

    try {
      // 1. Upload files to private bucket "form-uploads"
      const fileFields = form.form_fields.filter(
        (f) => f.field_type === 'image' || f.field_type === 'pdf'
      );
      const uploadedFilePaths: Record<string, string> = {};

      for (let i = 0; i < fileFields.length; i++) {
        const ff = fileFields[i];
        const file = fileValues[ff.id];
        if (file) {
          setUploadStatus(`Uploading document (${i + 1} of ${fileFields.length}): ${ff.label}...`);
          try {
            const path = await uploadFormFieldFile(form.id, responseId, ff.id, file);
            uploadedFilePaths[ff.id] = path;
          } catch (uploadErr: any) {
            console.error(`File upload failed for ${ff.label}:`, uploadErr);
            throw new Error(
              `Upload failed for "${ff.label}". ${uploadErr.message || 'Please check your connection and retry.'}`
            );
          }
        }
      }

      // 2. Build snapshot answers: answers = { "<fieldId>": { "label": "...", "type": "...", "value": ... } }
      setUploadStatus('Recording your response...');
      const snapshotAnswers: Record<string, FormResponseAnswerSnapshot> = {};

      for (const field of form.form_fields) {
        if (field.field_type === 'image' || field.field_type === 'pdf') {
          const path = uploadedFilePaths[field.id];
          if (path) {
            snapshotAnswers[field.id] = {
              label: field.label,
              type: field.field_type,
              value: path,
            };
          } else {
            // Optional empty field
            snapshotAnswers[field.id] = {
              label: field.label,
              type: field.field_type,
              value: null,
            };
          }
        } else {
          const val = answers[field.id];
          snapshotAnswers[field.id] = {
            label: field.label,
            type: field.field_type,
            value: val !== undefined && String(val).trim() !== '' ? val : null,
          };
        }
      }

      // 3. Insert response without .select()
      await insertFormResponse({
        id: responseId,
        form_id: form.id,
        answers: snapshotAnswers,
        status: 'new',
      });

      // 4. Success confirmation
      const refNumber = 'FORM-' + responseId.slice(0, 8).toUpperCase();
      setSubmittedRef(refNumber);

      addToast({
        type: 'success',
        title: 'Response Submitted',
        message: `Your submission reference number is ${refNumber}.`,
      });

      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      console.error('Form submission error:', err);

      // Check if rejection was due to the form just closing
      let hasClosed = false;
      try {
        const stillOpen = await checkIsFormOpen(form.id);
        if (!stillOpen) {
          hasClosed = true;
          setIsOpenRightNow(false);
        }
      } catch (checkErr) {
        // ignore
      }

      const rawMsg = err?.message || '';
      if (
        hasClosed ||
        rawMsg.toLowerCase().includes('is_form_open') ||
        (rawMsg.toLowerCase().includes('form') && rawMsg.toLowerCase().includes('closed'))
      ) {
        const closedMsg = 'This form has just closed';
        setSubmitError(closedMsg);
        addToast({
          type: 'error',
          title: 'Form Closed',
          message: closedMsg,
          duration: 9000,
        });
      } else {
        const msg = rawMsg || 'An error occurred while submitting your response. Please try again.';
        setSubmitError(msg);
        addToast({
          type: 'error',
          title: 'Submission Failed',
          message: msg,
          duration: 8000,
        });
      }
      // Note: Data is intentionally retained on screen!
    } finally {
      setIsSubmitting(false);
      setUploadStatus('');
    }
  };

  const handleCopyRef = () => {
    if (submittedRef) {
      navigator.clipboard.writeText(submittedRef);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2500);
      addToast({
        type: 'info',
        title: 'Copied',
        message: 'Reference number copied to clipboard.',
      });
    }
  };

  // 1. Loading State
  if (isLoading) {
    return (
      <div className="py-12 max-w-3xl mx-auto px-4">
        <Card variant="default" padding="lg" className="space-y-4">
          <Skeleton className="h-8 w-2/3 rounded" />
          <Skeleton className="h-4 w-1/2 rounded" />
          <div className="space-y-4 pt-6">
            <Skeleton className="h-10 w-full rounded" />
            <Skeleton className="h-10 w-full rounded" />
            <Skeleton className="h-24 w-full rounded" />
          </div>
        </Card>
      </div>
    );
  }

  // 2. Closed State for Public Visitors (Form not open and user is not admin)
  if (!form || (!isOpenRightNow && !isAdmin)) {
    return (
      <div className="py-16 max-w-2xl mx-auto px-4 text-center">
        <SEO
          title="Form Unavailable | C.N.S. Paramedical & Nursing College"
          description="This online form or survey is currently closed or not accepting responses."
        />
        <Card variant="surface-light" padding="lg" className="border-t-4 border-t-amber-500 shadow-xl py-12">
          <div className="w-16 h-16 rounded-full bg-amber-500/10 text-amber-600 flex items-center justify-center mx-auto mb-4">
            <Lock className="w-8 h-8" aria-hidden="true" />
          </div>

          <Badge variant="warning" size="md" className="mb-3 font-bold">
            Form Inactive
          </Badge>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-navy mb-3">
            This form is not accepting responses right now
          </h1>

          <p className="text-sm sm:text-base text-ink-muted max-w-md mx-auto mb-6 leading-relaxed">
            The requested form is currently closed, paused by administration, or outside its active schedule. Please check back later or return to the college homepage.
          </p>

          <div className="flex items-center justify-center gap-3">
            <Link to="/">
              <Button variant="accent" size="lg" leftIcon={<Home className="w-4 h-4" />}>
                Return to Home
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <SEO
        title={`${form.title} | C.N.S. Paramedical & Nursing College`}
        description={form.description || `Submit your response for ${form.title} at C.N.S. Paramedical and Nursing College.`}
      />

      {/* Hero Header */}
      <div className="bg-navy-dark text-white py-10 md:py-14 border-b-4 border-brand">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <Badge variant="accent" size="sm" className="mb-2">
            Online Submission
          </Badge>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
            {form.title}
          </h1>
          {form.description && (
            <p className="text-slate-300 text-sm sm:text-base mt-2 leading-relaxed whitespace-pre-line max-w-2xl">
              {form.description}
            </p>
          )}
        </div>
      </div>

      <Section id="form-container" bgVariant="surface" className="py-8 sm:py-12">
        <div className="max-w-3xl mx-auto px-4 sm:px-0">
          {/* SUCCESS CONFIRMATION SCREEN */}
          {submittedRef ? (
            <Card
              variant="surface-light"
              padding="lg"
              className="border-t-4 border-t-status-success shadow-xl text-center py-10"
            >
              <div className="w-16 h-16 rounded-full bg-status-success-soft text-status-success flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-10 h-10" />
              </div>

              <Badge variant="accent" size="md" className="mb-2">
                Response Recorded
              </Badge>

              <h2 className="text-2xl sm:text-3xl font-extrabold text-navy mb-2">
                Thank You for Your Submission
              </h2>

              <p className="text-sm text-ink-muted max-w-md mx-auto mb-6">
                Your response for <strong>{form.title}</strong> has been received by college authorities.
              </p>

              {/* Reference Card */}
              <div className="bg-surface rounded-xl p-6 border-2 border-dashed border-brand/40 max-w-sm mx-auto mb-8 shadow-xs">
                <span className="text-2xs uppercase tracking-wider font-bold text-ink-light block mb-1">
                  Submission Reference ID
                </span>
                <div className="font-mono text-2xl font-black text-brand tracking-widest my-2 select-all">
                  {submittedRef}
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleCopyRef}
                  className="mt-2"
                  leftIcon={<Copy className="w-3.5 h-3.5" />}
                >
                  {copiedRef ? 'Copied Reference!' : 'Copy Reference'}
                </Button>
              </div>

              <div className="flex items-center justify-center gap-3">
                <Link to="/">
                  <Button variant="accent" size="lg" leftIcon={<Home className="w-4 h-4" />}>
                    Return to Home
                  </Button>
                </Link>
              </div>
            </Card>
          ) : (
            /* DYNAMIC FORM */
            <form
              ref={formRef}
              onSubmit={handleSubmit}
              noValidate
              className="space-y-6"
              aria-label={form.title}
            >
              {/* Admin Preview Banner when form is closed for students */}
              {!isOpenRightNow && isAdmin && (
                <div
                  role="alert"
                  className="p-4 rounded-xl bg-amber-50 border-2 border-amber-400 text-amber-900 flex items-start gap-3 shadow-sm"
                >
                  <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-bold text-sm sm:text-base">
                      Admin preview: this form is closed for students
                    </h3>
                    <p className="text-xs sm:text-sm text-amber-800 mt-0.5">
                      You are previewing this form as a logged-in administrator. Public visitors currently see the closed notice. The submit button is disabled in preview mode.
                    </p>
                  </div>
                </div>
              )}

              {/* Hidden Honeypot Field */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="hp_check">Leave empty</label>
                <input
                  type="text"
                  id="hp_check"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                  tabIndex={-1}
                  autoComplete="off"
                />
              </div>

              {/* Submission Error Banner */}
              {submitError && (
                <div
                  role="alert"
                  className="p-4 rounded-xl bg-status-error-soft border border-status-error/40 text-ink flex items-start gap-3 shadow-sm"
                >
                  <AlertCircle className="w-5 h-5 text-status-error shrink-0 mt-0.5" />
                  <div className="flex-1 text-sm">
                    <p className="font-bold text-status-error">Submission Error</p>
                    <p className="text-xs sm:text-sm mt-0.5">{submitError}</p>
                  </div>
                </div>
              )}

              {/* Fields Container */}
              <Card variant="default" padding="lg" className="space-y-6 shadow-card border border-border-subtle">
                {form.form_fields.map((field) => {
                  const errorMsg = fieldErrors[field.id];

                  return (
                    <div
                      key={field.id}
                      className="space-y-1.5 pb-5 border-b border-border-subtle/80 last:border-b-0 last:pb-0"
                    >
                      <label htmlFor={`field-${field.id}`} className="block text-sm font-bold text-ink">
                        {field.label}
                        {field.required && (
                          <span className="text-status-error ml-1" title="Required field">*</span>
                        )}
                      </label>

                      {field.help_text && (
                        <p className="text-xs text-ink-muted leading-relaxed">
                          {field.help_text}
                        </p>
                      )}

                      {/* FIELD TYPE: TEXT */}
                      {field.field_type === 'text' && (
                        <input
                          type="text"
                          id={`field-${field.id}`}
                          value={answers[field.id] || ''}
                          onChange={(e) => handleInputChange(field.id, e.target.value)}
                          placeholder="Your answer"
                          className="w-full text-sm p-2.5 rounded-lg border border-border bg-surface text-ink focus-ring"
                        />
                      )}

                      {/* FIELD TYPE: TEXTAREA */}
                      {field.field_type === 'textarea' && (
                        <textarea
                          id={`field-${field.id}`}
                          rows={4}
                          value={answers[field.id] || ''}
                          onChange={(e) => handleInputChange(field.id, e.target.value)}
                          placeholder="Your detailed response..."
                          className="w-full text-sm p-2.5 rounded-lg border border-border bg-surface text-ink focus-ring"
                        />
                      )}

                      {/* FIELD TYPE: NUMBER */}
                      {field.field_type === 'number' && (
                        <input
                          type="number"
                          id={`field-${field.id}`}
                          value={answers[field.id] || ''}
                          onChange={(e) => handleInputChange(field.id, e.target.value)}
                          placeholder="0"
                          className="w-full text-sm p-2.5 rounded-lg border border-border bg-surface text-ink focus-ring font-mono"
                        />
                      )}

                      {/* FIELD TYPE: DATE */}
                      {field.field_type === 'date' && (
                        <input
                          type="date"
                          id={`field-${field.id}`}
                          value={answers[field.id] || ''}
                          onChange={(e) => handleInputChange(field.id, e.target.value)}
                          className="w-full text-sm p-2.5 rounded-lg border border-border bg-surface text-ink focus-ring font-mono"
                        />
                      )}

                      {/* FIELD TYPE: DROPDOWN */}
                      {field.field_type === 'dropdown' && (
                        <select
                          id={`field-${field.id}`}
                          value={answers[field.id] || ''}
                          onChange={(e) => handleInputChange(field.id, e.target.value)}
                          className="w-full text-sm p-2.5 rounded-lg border border-border bg-surface text-ink focus-ring cursor-pointer"
                        >
                          <option value="">-- Please select an option --</option>
                          {field.options &&
                            field.options.map((opt, oIdx) => (
                              <option key={oIdx} value={opt}>
                                {opt}
                              </option>
                            ))}
                        </select>
                      )}

                      {/* FIELD TYPE: IMAGE */}
                      {field.field_type === 'image' && (
                        <div className="space-y-1.5">
                          <label className="flex flex-col items-center justify-center p-5 border-2 border-dashed border-border rounded-lg bg-surface-light hover:bg-brand-faint/30 cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-brand">
                            <Upload className="w-5 h-5 text-brand mb-1" />
                            <span className="text-xs font-semibold text-brand">
                              {fileValues[field.id] ? fileValues[field.id].name : 'Choose Image File'}
                            </span>
                            <span className="text-3xs text-ink-light mt-0.5">
                              JPG, JPEG, or PNG only (Max {field.max_file_kb || 2048} KB)
                            </span>
                            <input
                              type="file"
                              id={`field-${field.id}`}
                              accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                              onChange={(e) => handleFileChange(field, e)}
                              className="sr-only"
                            />
                          </label>
                          <p className="text-3xs text-ink-light font-mono">
                            Allowed size: max {field.max_file_kb || 2048} KB (≈ {((field.max_file_kb || 2048) / 1024).toFixed(2)} MB)
                          </p>
                        </div>
                      )}

                      {/* FIELD TYPE: PDF */}
                      {field.field_type === 'pdf' && (
                        <div className="space-y-1.5">
                          <label className="flex flex-col items-center justify-center p-5 border-2 border-dashed border-border rounded-lg bg-surface-light hover:bg-brand-faint/30 cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-brand">
                            <Upload className="w-5 h-5 text-brand mb-1" />
                            <span className="text-xs font-semibold text-brand">
                              {fileValues[field.id] ? fileValues[field.id].name : 'Choose PDF Document'}
                            </span>
                            <span className="text-3xs text-ink-light mt-0.5">
                              PDF only (Max {field.max_file_kb || 2048} KB)
                            </span>
                            <input
                              type="file"
                              id={`field-${field.id}`}
                              accept=".pdf,application/pdf"
                              onChange={(e) => handleFileChange(field, e)}
                              className="sr-only"
                            />
                          </label>
                          <p className="text-3xs text-ink-light font-mono">
                            Allowed size: max {field.max_file_kb || 2048} KB (≈ {((field.max_file_kb || 2048) / 1024).toFixed(2)} MB)
                          </p>
                        </div>
                      )}

                      {/* Field Error Message */}
                      {errorMsg && (
                        <p className="text-xs text-status-error font-medium mt-1 flex items-center gap-1" role="alert">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{errorMsg}</span>
                        </p>
                      )}
                    </div>
                  );
                })}

                {/* Submit Action Button */}
                <div className="pt-4 border-t border-border-subtle">
                  <Button
                    type="submit"
                    variant="accent"
                    size="lg"
                    disabled={isSubmitting || (!isOpenRightNow && isAdmin)}
                    className="w-full sm:w-auto min-w-[200px] shadow-md"
                    rightIcon={isSubmitting ? undefined : <ArrowRight className="w-4 h-4" />}
                  >
                    {isSubmitting
                      ? uploadStatus || 'Submitting...'
                      : !isOpenRightNow && isAdmin
                      ? 'Submit Disabled (Admin Preview)'
                      : 'Submit Form'}
                  </Button>

                  {!isOpenRightNow && isAdmin && (
                    <p className="text-xs text-amber-700 font-medium mt-2">
                      Submission is disabled in admin preview mode because this form is closed for students.
                    </p>
                  )}
                </div>
              </Card>
            </form>
          )}
        </div>
      </Section>
    </div>
  );
};
export default PublicForm;
