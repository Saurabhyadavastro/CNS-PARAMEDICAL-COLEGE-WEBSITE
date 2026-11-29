import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { 
  ArrowLeft, 
  Download, 
  Search, 
  RefreshCw, 
  Play, 
  Pause, 
  Trash2, 
  ChevronLeft, 
  ChevronRight, 
  Eye, 
  X, 
  ExternalLink, 
  FileText, 
  Image as ImageIcon, 
  Calendar, 
  Clock, 
  AlertCircle,
  FileSpreadsheet,
  Edit,
  Save,
  AlertTriangle
} from 'lucide-react';
import { 
  fetchFormWithFields, 
  fetchFormResponses, 
  updateFormResponseStatusAndNotes, 
  deleteFormResponse, 
  createSignedUrlForFormUpload, 
  toggleFormStatus, 
  computeFormState, 
  formatIstDate, 
  subscribeFormsChange,
  FormItem, 
  FormFieldItem, 
  FormResponseItem,
  FormStatus
} from '../../lib/dataStore';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Skeleton } from '../../components/common/Skeleton';
import { useToast } from '../../components/ui/Toast';
import { SEO } from '../../components/common/SEO';

type ResponseStatus = 'all' | 'new' | 'under_review' | 'approved' | 'rejected';

export const AdminFormResponses: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { addToast } = useToast();

  // Form Metadata State
  const [form, setForm] = useState<(FormItem & { form_fields: FormFieldItem[] }) | null>(null);
  const [isLoadingForm, setIsLoadingForm] = useState(true);
  const [isTogglingStatus, setIsTogglingStatus] = useState(false);

  // Response List State
  const [responses, setResponses] = useState<FormResponseItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoadingResponses, setIsLoadingResponses] = useState(true);
  const [responsesError, setResponsesError] = useState<string | null>(null);

  // Filter & Pagination State
  const [statusFilter, setStatusFilter] = useState<ResponseStatus>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 25;

  // Detail Drawer State
  const [selectedResponse, setSelectedResponse] = useState<FormResponseItem | null>(null);
  const [editingStatus, setEditingStatus] = useState<'new' | 'under_review' | 'approved' | 'rejected'>('new');
  const [editingNotes, setEditingNotes] = useState('');
  const [isSavingStatus, setIsSavingStatus] = useState(false);
  const [signedUrls, setSignedUrls] = useState<Record<string, { url: string; expiresAt: number }>>({});
  const [loadingSignedUrls, setLoadingSignedUrls] = useState<Record<string, boolean>>({});

  // Single Response Delete Confirmation
  const [responseToDelete, setResponseToDelete] = useState<FormResponseItem | null>(null);
  const [isDeletingResponse, setIsDeletingResponse] = useState(false);

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Load Form Metadata
  const loadFormDetails = useCallback(async () => {
    if (!id) return;
    try {
      const { form: formData } = await fetchFormWithFields(id);
      setForm(formData);
    } catch (err: any) {
      console.error('Error loading form details:', err);
      addToast({
        type: 'error',
        title: 'Error Loading Form',
        message: err.message || 'Could not fetch form information.',
      });
    } finally {
      setIsLoadingForm(false);
    }
  }, [id, addToast]);

  // Load Responses with current filters
  const loadResponses = useCallback(async () => {
    if (!id) return;
    setIsLoadingResponses(true);
    setResponsesError(null);
    try {
      const { responses: data, totalCount: count } = await fetchFormResponses(id, {
        status: statusFilter,
        search: debouncedSearch,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        page,
        pageSize,
      });
      setResponses(data);
      setTotalCount(count);
    } catch (err: any) {
      console.error('Error loading responses:', err);
      setResponsesError(err.message || 'Failed to load form responses.');
      addToast({
        type: 'error',
        title: 'Query Error',
        message: err.message || 'Could not load form responses from database.',
      });
    } finally {
      setIsLoadingResponses(false);
    }
  }, [id, statusFilter, debouncedSearch, fromDate, toDate, page, pageSize, addToast]);

  useEffect(() => {
    loadFormDetails();
  }, [loadFormDetails]);

  useEffect(() => {
    loadResponses();
  }, [loadResponses]);

  useEffect(() => {
    const unsub = subscribeFormsChange(() => {
      loadFormDetails();
      loadResponses();
    });
    return unsub;
  }, [loadFormDetails, loadResponses]);

  // Toggle Form Status (Pause / Resume)
  const handleToggleStatus = async () => {
    if (!form) return;
    const nextStatus: FormStatus = form.status === 'paused' ? 'open' : 'paused';
    setIsTogglingStatus(true);
    try {
      await toggleFormStatus(form.id, nextStatus);
      addToast({
        type: 'success',
        title: nextStatus === 'open' ? 'Form Resumed' : 'Form Paused',
        message: `Form "${form.title}" is now ${nextStatus === 'open' ? 'accepting responses' : 'paused'}.`,
      });
      await loadFormDetails();
    } catch (err: any) {
      console.error('Toggle status error:', err);
      addToast({
        type: 'error',
        title: 'Update Failed',
        message: err.message || 'Could not toggle form status.',
      });
    } finally {
      setIsTogglingStatus(false);
    }
  };

  // Open Detail Drawer
  const handleOpenDetail = (resp: FormResponseItem) => {
    setSelectedResponse(resp);
    setEditingStatus(resp.status);
    setEditingNotes(resp.admin_notes || '');
  };

  // Generate signed URL for a file
  const loadSignedUrlForFile = useCallback(async (filePath: string) => {
    if (!filePath) return;
    const existing = signedUrls[filePath];
    // Check if valid and has at least 30s remaining
    if (existing && existing.expiresAt > Date.now() + 30000) {
      return;
    }

    setLoadingSignedUrls((prev) => ({ ...prev, [filePath]: true }));
    try {
      const url = await createSignedUrlForFormUpload(filePath, 300);
      setSignedUrls((prev) => ({
        ...prev,
        [filePath]: {
          url,
          expiresAt: Date.now() + 290000,
        },
      }));
    } catch (err: any) {
      console.error('Error creating signed URL for', filePath, err);
      addToast({
        type: 'error',
        title: 'File Access Error',
        message: `Could not generate secure access link: ${err.message}`,
      });
    } finally {
      setLoadingSignedUrls((prev) => ({ ...prev, [filePath]: false }));
    }
  }, [signedUrls, addToast]);

  // When selected response changes, fetch signed URLs for its file uploads
  useEffect(() => {
    if (!selectedResponse?.answers) return;
    const answers = selectedResponse.answers as Record<string, any>;
    Object.values(answers).forEach((ans: any) => {
      if ((ans?.type === 'image' || ans?.type === 'pdf') && typeof ans?.value === 'string') {
        loadSignedUrlForFile(ans.value);
      }
    });
  }, [selectedResponse, loadSignedUrlForFile]);

  // Save Response Status & Admin Notes
  const handleSaveStatusAndNotes = async () => {
    if (!selectedResponse) return;
    setIsSavingStatus(true);
    try {
      const updated = await updateFormResponseStatusAndNotes(
        selectedResponse.id,
        editingStatus,
        editingNotes
      );
      setSelectedResponse(updated);
      setResponses((prev) =>
        prev.map((r) => (r.id === updated.id ? { ...r, ...updated } : r))
      );
      addToast({
        type: 'success',
        title: 'Response Updated',
        message: 'Status and administrative notes saved successfully.',
      });
    } catch (err: any) {
      console.error('Save response error:', err);
      addToast({
        type: 'error',
        title: 'Save Failed',
        message: err.message || 'Could not update response in database.',
      });
    } finally {
      setIsSavingStatus(false);
    }
  };

  // Delete Single Response
  const handleConfirmDeleteResponse = async () => {
    if (!responseToDelete) return;
    setIsDeletingResponse(true);
    try {
      const filePaths: string[] = [];
      if (responseToDelete.answers && typeof responseToDelete.answers === 'object') {
        Object.values(responseToDelete.answers).forEach((ans: any) => {
          if (
            (ans?.type === 'image' || ans?.type === 'pdf') &&
            typeof ans?.value === 'string' &&
            ans.value.trim()
          ) {
            filePaths.push(ans.value.trim());
          }
        });
      }

      await deleteFormResponse(responseToDelete.id, filePaths);
      addToast({
        type: 'success',
        title: 'Response Deleted',
        message: 'The submission and its uploaded files were permanently deleted.',
      });

      if (selectedResponse?.id === responseToDelete.id) {
        setSelectedResponse(null);
      }
      setResponseToDelete(null);
      await loadResponses();
    } catch (err: any) {
      console.error('Delete response error:', err);
      addToast({
        type: 'error',
        title: 'Delete Failed',
        message: err.message || 'Could not delete response from database.',
      });
    } finally {
      setIsDeletingResponse(false);
    }
  };

  // Export Filtered Responses to CSV
  const handleExportCsv = async () => {
    if (!form) return;
    try {
      addToast({
        type: 'info',
        title: 'Exporting Data',
        message: 'Preparing CSV download of filtered responses...',
      });

      // Fetch all matching filtered responses (up to 5000)
      const { responses: allFiltered } = await fetchFormResponses(form.id, {
        status: statusFilter,
        search: debouncedSearch,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        page: 1,
        pageSize: 5000,
      });

      if (allFiltered.length === 0) {
        addToast({
          type: 'warning',
          title: 'No Data to Export',
          message: 'There are no responses matching the current filter criteria.',
        });
        return;
      }

      // Collect all question field keys and labels
      const fieldList: { id: string; label: string }[] = [];
      const seenIds = new Set<string>();

      // From defined form fields first
      if (form.form_fields && form.form_fields.length > 0) {
        form.form_fields.forEach((f) => {
          seenIds.add(f.id);
          fieldList.push({ id: f.id, label: f.label });
        });
      }

      // Check all responses for any additional field snapshot labels
      allFiltered.forEach((r) => {
        if (r.answers && typeof r.answers === 'object') {
          Object.entries(r.answers).forEach(([fieldId, ans]: [string, any]) => {
            if (!seenIds.has(fieldId)) {
              seenIds.add(fieldId);
              fieldList.push({
                id: fieldId,
                label: ans?.label || `Field ${fieldId.slice(0, 6)}`,
              });
            }
          });
        }
      });

      // Helper for CSV cell quoting
      const escapeCsv = (str: any) => `"${String(str ?? '').replace(/"/g, '""')}"`;

      // Header row
      const headers = [
        'Reference ID',
        'Submitted Date (IST)',
        'Status',
        'Admin Notes',
        ...fieldList.map((f) => f.label),
      ];

      const csvRows: string[] = [headers.map(escapeCsv).join(',')];

      // Row per response
      allFiltered.forEach((r) => {
        const refId = `FORM-${r.id.slice(0, 8).toUpperCase()}`;
        const dateIst = formatIstDate(r.created_at);
        const status = r.status;
        const notes = r.admin_notes || '';

        const fieldValues = fieldList.map((f) => {
          const ans = r.answers?.[f.id];
          if (!ans) return '';
          if (ans.type === 'image' || ans.type === 'pdf') {
            // Requirement: file answers show file name only (no URLs)
            if (typeof ans.value === 'string') {
              return ans.value.split('/').pop() || 'file';
            }
            return 'file';
          }
          return ans.value ?? '';
        });

        const rowValues = [refId, dateIst, status, notes, ...fieldValues];
        csvRows.push(rowValues.map(escapeCsv).join(','));
      });

      const csvContent = '\uFEFF' + csvRows.join('\r\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      const safeSlug = form.slug.replace(/[^a-z0-9_-]/gi, '-');
      link.setAttribute('download', `${safeSlug}-responses-${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      addToast({
        type: 'success',
        title: 'Export Complete',
        message: `Successfully downloaded ${allFiltered.length} records.`,
      });
    } catch (err: any) {
      console.error('CSV export error:', err);
      addToast({
        type: 'error',
        title: 'Export Failed',
        message: err.message || 'Could not export responses to CSV.',
      });
    }
  };

  // Helper for status badge
  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'new':
        return <Badge variant="warning">New</Badge>;
      case 'under_review':
        return <Badge variant="brand">Under Review</Badge>;
      case 'approved':
        return <Badge variant="success">Approved</Badge>;
      case 'rejected':
        return <Badge variant="neutral">Rejected</Badge>;
      default:
        return <Badge variant="neutral">{status}</Badge>;
    }
  };

  // The first 3 fields from form structure to show in table
  const previewFields = useMemo(() => {
    if (!form?.form_fields) return [];
    return [...form.form_fields]
      .sort((a, b) => a.position - b.position)
      .slice(0, 3);
  }, [form]);

  const totalPages = Math.ceil(totalCount / pageSize) || 1;
  const formState = form ? computeFormState(form) : null;

  return (
    <div className="space-y-6">
      <SEO
        title={form ? `Responses: ${form.title}` : 'Form Submissions'}
        description="Review, verify, filter, and export student responses and submitted documents."
      />

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-border-subtle">
        <div className="flex items-start sm:items-center gap-3">
          <Link to="/admin/forms">
            <Button variant="ghost" size="sm" leftIcon={<ArrowLeft className="w-4 h-4" />}>
              All Forms
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-extrabold text-navy">
                {isLoadingForm ? 'Loading form...' : form?.title || 'Form Responses'}
              </h1>
              {formState && (
                <Badge variant={formState.variant} size="sm" className="font-bold">
                  {formState.label}
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-2 text-2xs sm:text-xs text-ink-muted mt-0.5">
              <span>Slug: <code className="font-mono text-brand">/forms/{form?.slug}</code></span>
              <span>&bull;</span>
              <span>Total Submissions: <strong className="text-navy">{totalCount}</strong></span>
            </div>
          </div>
        </div>

        {/* Header Action Buttons */}
        <div className="flex items-center gap-2 shrink-0">
          {form && form.status !== 'draft' && (
            <Button
              variant="secondary"
              size="sm"
              isLoading={isTogglingStatus}
              onClick={handleToggleStatus}
              leftIcon={
                form.status === 'paused' ? (
                  <Play className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Pause className="w-3.5 h-3.5 text-amber-600" />
                )
              }
            >
              {form.status === 'paused' ? 'Resume Form' : 'Pause Form'}
            </Button>
          )}

          {form && (
            <Link to={`/admin/forms/${form.id}/edit`}>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Edit className="w-3.5 h-3.5" />}
              >
                Edit Form
              </Button>
            </Link>
          )}

          <Button
            variant="accent"
            size="sm"
            onClick={handleExportCsv}
            disabled={isLoadingResponses || totalCount === 0}
            leftIcon={<Download className="w-3.5 h-3.5" />}
          >
            Export CSV
          </Button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <Card variant="default" padding="md" className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          {/* Status Filter */}
          <div className="lg:col-span-3">
            <label htmlFor="filter-status" className="block text-2xs font-bold text-ink-muted uppercase mb-1">
              Response Status
            </label>
            <select
              id="filter-status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as ResponseStatus);
                setPage(1);
              }}
              className="w-full h-9 rounded-md border border-border bg-white px-3 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-brand"
            >
              <option value="all">All Statuses</option>
              <option value="new">New ({responses.filter((r) => r.status === 'new').length} on page)</option>
              <option value="under_review">Under Review</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          {/* From Date (IST) */}
          <div className="lg:col-span-2">
            <label htmlFor="filter-from-date" className="block text-2xs font-bold text-ink-muted uppercase mb-1">
              From Date (IST)
            </label>
            <input
              type="date"
              id="filter-from-date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              className="w-full h-9 rounded-md border border-border bg-white px-2.5 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>

          {/* To Date (IST) */}
          <div className="lg:col-span-2">
            <label htmlFor="filter-to-date" className="block text-2xs font-bold text-ink-muted uppercase mb-1">
              To Date (IST)
            </label>
            <input
              type="date"
              id="filter-to-date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              className="w-full h-9 rounded-md border border-border bg-white px-2.5 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>

          {/* Text Search */}
          <div className="lg:col-span-4">
            <label htmlFor="search-answers" className="block text-2xs font-bold text-ink-muted uppercase mb-1">
              Search Answers & Reference
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-ink-light" />
              <input
                type="text"
                id="search-answers"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by student name, roll, phone, etc..."
                className="w-full h-9 pl-8 pr-3 rounded-md border border-border bg-white text-xs text-ink focus:outline-none focus:ring-2 focus:ring-brand"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-light hover:text-ink p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Reset Filters / Refresh */}
          <div className="lg:col-span-1 flex items-center gap-1">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setStatusFilter('all');
                setFromDate('');
                setToDate('');
                setSearchQuery('');
                setPage(1);
                loadResponses();
              }}
              title="Reset all filters"
              className="w-full h-9 px-2 text-xs"
            >
              Reset
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={loadResponses}
              isLoading={isLoadingResponses}
              title="Refresh responses"
              className="h-9 px-2 text-xs text-ink-muted"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </Card>

      {/* Responses Table Card */}
      <Card variant="default" padding="none" className="overflow-hidden">
        {/* Error State */}
        {responsesError && (
          <div className="p-8 text-center bg-status-error-soft/30 border-b border-status-error/20">
            <AlertCircle className="w-8 h-8 text-status-error mx-auto mb-2" />
            <h3 className="text-base font-bold text-status-error">Failed to Load Responses</h3>
            <p className="text-xs text-ink-muted mt-1 max-w-md mx-auto">{responsesError}</p>
            <Button
              variant="secondary"
              size="sm"
              onClick={loadResponses}
              className="mt-4"
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Retry
            </Button>
          </div>
        )}

        {/* Loading Skeleton */}
        {isLoadingResponses && !responsesError && (
          <div className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <Skeleton className="h-5 w-40 rounded" />
              <Skeleton className="h-5 w-24 rounded" />
            </div>
            <div className="space-y-3">
              {[...Array(6)].map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded" />
              ))}
            </div>
          </div>
        )}

        {/* Empty State */}
        {!isLoadingResponses && !responsesError && responses.length === 0 && (
          <div className="p-12 text-center">
            <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-3 text-slate-400">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-navy">No Responses Found</h3>
            <p className="text-xs text-ink-muted max-w-md mx-auto mt-1">
              {statusFilter !== 'all' || fromDate || toDate || debouncedSearch
                ? 'No submissions match your active filter and search criteria. Try resetting filters.'
                : 'No submissions have been recorded for this form yet.'}
            </p>
            {(statusFilter !== 'all' || fromDate || toDate || debouncedSearch) && (
              <Button
                variant="secondary"
                size="sm"
                className="mt-4"
                onClick={() => {
                  setStatusFilter('all');
                  setFromDate('');
                  setToDate('');
                  setSearchQuery('');
                  setPage(1);
                }}
              >
                Clear Filters
              </Button>
            )}
          </div>
        )}

        {/* Table View */}
        {!isLoadingResponses && !responsesError && responses.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-surface-light border-b border-border text-ink-muted font-bold uppercase tracking-wider text-2xs">
                  <th className="px-5 py-3 min-w-[120px]">Reference</th>
                  <th className="px-4 py-3 min-w-[150px]">Submitted (IST)</th>
                  <th className="px-4 py-3 min-w-[100px]">Status</th>
                  {previewFields.map((field) => (
                    <th key={field.id} className="px-4 py-3 min-w-[160px] truncate max-w-[200px]" title={field.label}>
                      {field.label}
                    </th>
                  ))}
                  <th className="px-5 py-3 text-right min-w-[120px]">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle bg-white">
                {responses.map((resp) => {
                  const refId = `FORM-${resp.id.slice(0, 8).toUpperCase()}`;
                  const answers = (resp.answers || {}) as Record<string, any>;

                  return (
                    <tr
                      key={resp.id}
                      className="hover:bg-surface-light/60 transition-colors cursor-pointer"
                      onClick={() => handleOpenDetail(resp)}
                    >
                      {/* Reference ID */}
                      <td className="px-5 py-3.5 whitespace-nowrap font-mono font-bold text-brand">
                        {refId}
                      </td>

                      {/* Submitted Date IST */}
                      <td className="px-4 py-3.5 whitespace-nowrap text-ink-muted">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{formatIstDate(resp.created_at)}</span>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {renderStatusBadge(resp.status)}
                      </td>

                      {/* First 3 Fields' Answers */}
                      {previewFields.map((field) => {
                        const ans = answers[field.id];
                        let content: React.ReactNode = <span className="text-slate-300">—</span>;

                        if (ans) {
                          if (ans.type === 'image') {
                            content = (
                              <span className="inline-flex items-center gap-1 text-2xs text-brand bg-brand/5 px-2 py-0.5 rounded font-mono">
                                <ImageIcon className="w-3 h-3" />
                                <span>Image</span>
                              </span>
                            );
                          } else if (ans.type === 'pdf') {
                            content = (
                              <span className="inline-flex items-center gap-1 text-2xs text-red-600 bg-red-50 px-2 py-0.5 rounded font-mono">
                                <FileText className="w-3 h-3" />
                                <span>PDF Document</span>
                              </span>
                            );
                          } else if (ans.value !== undefined && ans.value !== null && ans.value !== '') {
                            content = (
                              <span className="text-ink truncate block max-w-[180px]" title={String(ans.value)}>
                                {String(ans.value)}
                              </span>
                            );
                          }
                        }

                        return (
                          <td key={field.id} className="px-4 py-3.5">
                            {content}
                          </td>
                        );
                      })}

                      {/* Action Button */}
                      <td className="px-5 py-3.5 whitespace-nowrap text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenDetail(resp);
                          }}
                          leftIcon={<Eye className="w-3.5 h-3.5" />}
                          className="h-7 px-2.5 text-2xs"
                        >
                          View
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Bar */}
        {!isLoadingResponses && !responsesError && totalCount > 0 && (
          <div className="px-5 py-3 border-t border-border-subtle bg-surface-light flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-ink-muted">
            <div>
              Showing <strong className="text-ink font-bold">{(page - 1) * pageSize + 1}</strong> to{' '}
              <strong className="text-ink font-bold">{Math.min(page * pageSize, totalCount)}</strong> of{' '}
              <strong className="text-ink font-bold">{totalCount}</strong> responses
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-8 px-2.5 text-xs"
                leftIcon={<ChevronLeft className="w-3.5 h-3.5" />}
              >
                Previous
              </Button>
              <span className="px-2 text-2xs font-semibold">
                Page {page} of {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-8 px-2.5 text-xs"
                rightIcon={<ChevronRight className="w-3.5 h-3.5" />}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* DETAIL DRAWER / SLIDE-OVER */}
      {selectedResponse && (
        <div className="fixed inset-0 z-50 overflow-hidden bg-black/50 backdrop-blur-xs flex justify-end transition-opacity">
          <div className="w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-right duration-200">
            {/* Drawer Header */}
            <div className="px-6 py-4 bg-navy-dark text-white flex items-center justify-between border-b border-navy-border">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-accent text-sm font-bold">
                    FORM-{selectedResponse.id.slice(0, 8).toUpperCase()}
                  </span>
                  {renderStatusBadge(selectedResponse.status)}
                </div>
                <div className="text-2xs text-slate-300 flex items-center gap-1.5 mt-0.5">
                  <Clock className="w-3 h-3 text-slate-400" />
                  <span>Submitted: {formatIstDate(selectedResponse.created_at)}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedResponse(null)}
                className="p-1 rounded text-slate-300 hover:text-white hover:bg-navy-surface transition-colors"
                aria-label="Close detail panel"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Body (Scrollable) */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Status & Administrative Controls */}
              <div className="p-4 bg-surface-light rounded-lg border border-border space-y-3">
                <div className="text-xs font-bold text-navy flex items-center justify-between">
                  <span>Application Review Status & Admin Notes</span>
                  <Badge variant="neutral" size="sm">Admin Only</Badge>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="response-status-select" className="block text-2xs font-bold text-ink-muted uppercase mb-1">
                      Status
                    </label>
                    <select
                      id="response-status-select"
                      value={editingStatus}
                      onChange={(e) => setEditingStatus(e.target.value as any)}
                      className="w-full h-9 rounded border border-border bg-white px-3 text-xs text-ink focus:ring-2 focus:ring-brand font-semibold"
                    >
                      <option value="new">New</option>
                      <option value="under_review">Under Review</option>
                      <option value="approved">Approved</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>

                  <div className="flex items-end">
                    <Button
                      variant="accent"
                      size="sm"
                      onClick={handleSaveStatusAndNotes}
                      isLoading={isSavingStatus}
                      leftIcon={<Save className="w-3.5 h-3.5" />}
                      className="w-full h-9 text-xs"
                    >
                      Save Status & Notes
                    </Button>
                  </div>
                </div>

                <div>
                  <label htmlFor="admin-notes-textarea" className="block text-2xs font-bold text-ink-muted uppercase mb-1">
                    Internal Verification Notes
                  </label>
                  <textarea
                    id="admin-notes-textarea"
                    rows={2}
                    value={editingNotes}
                    onChange={(e) => setEditingNotes(e.target.value)}
                    placeholder="Enter document verification remarks, fee status, or internal remarks..."
                    className="w-full rounded border border-border bg-white p-2.5 text-xs text-ink focus:ring-2 focus:ring-brand resize-none"
                  />
                </div>
              </div>

              {/* Answers in Field Order (Using snapshot label) */}
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-navy border-b border-border-subtle pb-2 flex items-center justify-between">
                  <span>Submitted Questionnaire Answers</span>
                  <span className="text-2xs text-ink-muted font-normal">
                    Captured from applicant submission
                  </span>
                </h3>

                {(() => {
                  const answers = (selectedResponse.answers || {}) as Record<string, any>;
                  
                  // Collect fields ordered by form fields if available, plus any residual snapshot answers
                  const orderedItems: Array<{ key: string; label: string; type: string; value: any }> = [];
                  const seenKeys = new Set<string>();

                  if (form?.form_fields && form.form_fields.length > 0) {
                    form.form_fields.forEach((f) => {
                      seenKeys.add(f.id);
                      const ans = answers[f.id];
                      orderedItems.push({
                        key: f.id,
                        label: ans?.label || f.label,
                        type: ans?.type || f.field_type,
                        value: ans?.value ?? null,
                      });
                    });
                  }

                  // Additional fields that were in snapshot but deleted from form later
                  Object.entries(answers).forEach(([k, ans]: [string, any]) => {
                    if (!seenKeys.has(k)) {
                      orderedItems.push({
                        key: k,
                        label: ans?.label || `Field ${k.slice(0, 6)}`,
                        type: ans?.type || 'text',
                        value: ans?.value ?? null,
                      });
                    }
                  });

                  if (orderedItems.length === 0) {
                    return (
                      <div className="p-4 text-center text-xs text-ink-muted italic">
                        No answers recorded in this response.
                      </div>
                    );
                  }

                  return orderedItems.map((item, index) => {
                    const { key, label, type, value } = item;
                    const hasValue = value !== null && value !== undefined && value !== '';

                    return (
                      <div key={key} className="p-3.5 bg-surface-light rounded-lg border border-border-subtle space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-navy flex items-center gap-1.5">
                            <span className="w-5 h-5 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center text-2xs font-bold shrink-0">
                              {index + 1}
                            </span>
                            <span>{label}</span>
                          </span>
                          <span className="text-2xs font-mono text-ink-muted uppercase px-1.5 py-0.5 bg-white border border-border-subtle rounded">
                            {type}
                          </span>
                        </div>

                        {/* Text / Textarea / Number / Date / Dropdown */}
                        {type !== 'image' && type !== 'pdf' && (
                          <div className="text-xs text-ink font-medium bg-white p-2.5 rounded border border-border-subtle">
                            {hasValue ? String(value) : <span className="text-slate-300 italic">No answer provided</span>}
                          </div>
                        )}

                        {/* Image Answer */}
                        {type === 'image' && (
                          <div className="bg-white p-3 rounded border border-border-subtle space-y-2">
                            {hasValue && typeof value === 'string' ? (
                              (() => {
                                const signed = signedUrls[value];
                                const isLoading = loadingSignedUrls[value];

                                return (
                                  <div className="space-y-2">
                                    {isLoading && (
                                      <div className="h-36 flex items-center justify-center bg-slate-50 text-xs text-ink-muted">
                                        <RefreshCw className="w-4 h-4 animate-spin mr-2 text-brand" />
                                        Generating secure preview...
                                      </div>
                                    )}

                                    {!isLoading && signed?.url && (
                                      <div className="space-y-2">
                                        <div className="max-h-64 rounded overflow-hidden border border-border bg-slate-50 flex items-center justify-center">
                                          <img
                                            src={signed.url}
                                            alt={label}
                                            className="max-h-64 w-auto object-contain mx-auto"
                                            onError={() => loadSignedUrlForFile(value)}
                                          />
                                        </div>
                                        <div className="flex items-center justify-between text-2xs text-ink-muted">
                                          <span className="font-mono truncate max-w-[280px]">
                                            {value.split('/').pop()}
                                          </span>
                                          <div className="flex items-center gap-2">
                                            <button
                                              type="button"
                                              onClick={() => loadSignedUrlForFile(value)}
                                              className="text-brand hover:underline font-semibold"
                                            >
                                              Refresh URL
                                            </button>
                                            <a
                                              href={signed.url}
                                              target="_blank"
                                              rel="noreferrer"
                                              className="inline-flex items-center gap-1 text-brand font-bold hover:underline"
                                            >
                                              <span>Open Full Size</span>
                                              <ExternalLink className="w-3 h-3" />
                                            </a>
                                          </div>
                                        </div>
                                      </div>
                                    )}

                                    {!isLoading && !signed?.url && (
                                      <div className="p-3 bg-status-error-soft/30 rounded border border-status-error/20 text-2xs text-status-error flex items-center justify-between">
                                        <span>Failed to load signed image.</span>
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          onClick={() => loadSignedUrlForFile(value)}
                                          className="text-2xs h-6 px-2 text-brand"
                                        >
                                          Retry
                                        </Button>
                                      </div>
                                    )}
                                  </div>
                                );
                              })()
                            ) : (
                              <span className="text-slate-300 text-xs italic">No image uploaded</span>
                            )}
                          </div>
                        )}

                        {/* PDF Answer */}
                        {type === 'pdf' && (
                          <div className="bg-white p-3 rounded border border-border-subtle">
                            {hasValue && typeof value === 'string' ? (
                              (() => {
                                const signed = signedUrls[value];
                                const isLoading = loadingSignedUrls[value];
                                const fileName = value.split('/').pop() || 'document.pdf';

                                return (
                                  <div className="flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <div className="w-9 h-9 rounded bg-red-50 text-red-600 flex items-center justify-center shrink-0 border border-red-200">
                                        <FileText className="w-5 h-5" />
                                      </div>
                                      <div className="min-w-0">
                                        <div className="text-xs font-bold text-ink truncate" title={fileName}>
                                          {fileName}
                                        </div>
                                        <div className="text-2xs text-ink-muted">PDF Document (Private Upload)</div>
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-2 shrink-0">
                                      {isLoading ? (
                                        <span className="text-2xs text-ink-muted flex items-center gap-1">
                                          <RefreshCw className="w-3 h-3 animate-spin" />
                                          Generating link...
                                        </span>
                                      ) : signed?.url ? (
                                        <a
                                          href={signed.url}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-brand text-white text-xs font-bold hover:bg-brand-dark transition-colors shadow-2xs"
                                        >
                                          <span>Open PDF</span>
                                          <ExternalLink className="w-3.5 h-3.5" />
                                        </a>
                                      ) : (
                                        <Button
                                          variant="secondary"
                                          size="sm"
                                          onClick={() => loadSignedUrlForFile(value)}
                                          className="text-2xs h-7"
                                        >
                                          Load Link
                                        </Button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })()
                            ) : (
                              <span className="text-slate-300 text-xs italic">No document uploaded</span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  });
                })()}
              </div>

              {/* Danger Zone: Delete Response */}
              <div className="pt-4 border-t border-status-error/20">
                <div className="p-4 rounded-lg bg-status-error-soft/30 border border-status-error/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-bold text-status-error">Delete Submission</h4>
                    <p className="text-2xs text-ink-muted mt-0.5">
                      Permanently removes this record and cleans up any attached files from cloud storage.
                    </p>
                  </div>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => setResponseToDelete(selectedResponse)}
                    className="shrink-0 text-xs h-8"
                    leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                  >
                    Delete Response
                  </Button>
                </div>
              </div>
            </div>

            {/* Drawer Footer */}
            <div className="px-6 py-3 bg-surface-light border-t border-border-subtle flex items-center justify-end">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSelectedResponse(null)}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM DELETE RESPONSE MODAL */}
      <Modal
        isOpen={Boolean(responseToDelete)}
        onClose={() => setResponseToDelete(null)}
        title="Delete Submission Record"
        description="Are you sure you want to delete this response?"
      >
        <div className="space-y-4">
          <div className="p-3 bg-status-error-soft/40 border border-status-error/20 rounded-md text-xs text-status-error flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Permanent Deletion Warning</p>
              <p className="mt-1 text-2xs text-ink-muted">
                This action cannot be undone. The response row and all uploaded documents/images stored in the private cloud bucket for reference{' '}
                <strong className="text-navy font-mono">FORM-{responseToDelete?.id.slice(0, 8).toUpperCase()}</strong> will be immediately deleted.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setResponseToDelete(null)}
              disabled={isDeletingResponse}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              isLoading={isDeletingResponse}
              onClick={handleConfirmDeleteResponse}
              leftIcon={<Trash2 className="w-3.5 h-3.5" />}
            >
              Confirm Delete
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default AdminFormResponses;
