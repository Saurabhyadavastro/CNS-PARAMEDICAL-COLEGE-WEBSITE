import React, { useState, useEffect, useCallback } from 'react';
import { 
  GraduationCap, 
  Search, 
  Download, 
  RefreshCw, 
  Eye, 
  Trash2, 
  ExternalLink, 
  FileText, 
  Image as ImageIcon, 
  ChevronLeft, 
  ChevronRight, 
  AlertCircle,
  CheckCircle2,
  ShieldAlert,
  Clock,
  Play,
  Pause,
  Calendar,
  Save,
  XCircle
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { 
  fetchAdmissionSettings, 
  updateAdmissionSettings, 
  isoToIstInput, 
  istInputToIso, 
  formatIstDate, 
  subscribeAdmissionSettingsChange,
  AdmissionSettings 
} from '../../lib/dataStore';
import { Button } from '../../components/ui/Button';
import { Textarea } from '../../components/ui/Textarea';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Skeleton } from '../../components/common/Skeleton';
import { useToast } from '../../components/ui/Toast';
import { SEO } from '../../components/common/SEO';

export interface AdmissionApplication {
  id: string;
  created_at: string;
  session_year: string;
  course: 'ANM' | 'GNM' | 'B.Sc. Nursing';
  first_name: string;
  surname?: string | null;
  mother_name: string;
  father_name: string;
  dob: string;
  gender: 'Male' | 'Female' | 'Other';
  caste: 'GENERAL' | 'SC' | 'ST' | 'OBC' | 'NONE';
  freedom_fighter_dependant: boolean;
  handicapped: boolean;
  intermediate_stream: string;
  intermediate_board: string;
  intermediate_subjects: string[];
  english_option?: 'English Core' | 'English Elective' | 'Without English' | null;
  intermediate_percentage: number;
  mobile: string;
  email?: string | null;
  aadhaar_no?: string | null;
  address: string;
  pincode: string;
  country: string;
  state: string;
  district: string;
  highschool_roll_no: string;
  highschool_year: string;
  intermediate_roll_no: string;
  intermediate_year: string;
  highschool_marksheet_path: string;
  highschool_certificate_path: string;
  intermediate_marksheet_path: string;
  intermediate_certificate_path: string;
  photo_path: string;
  signature_path: string;
  consent: boolean;
  status: 'new' | 'under_review' | 'approved' | 'rejected';
  admin_notes?: string | null;
}

interface SignedDocInfo {
  url: string;
  error?: string;
  expiresAt: number;
  loading: boolean;
}

export const AdminAdmissions: React.FC = () => {
  const { addToast } = useToast();

  const [applications, setApplications] = useState<AdmissionApplication[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [totalCount, setTotalCount] = useState(0);

  // Filters & Search
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [sessionFilter, setSessionFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [availableSessions, setAvailableSessions] = useState<string[]>([]);

  // CSV Export
  const [isExporting, setIsExporting] = useState(false);

  // Detail Modal
  const [selectedApp, setSelectedApp] = useState<AdmissionApplication | null>(null);
  const [detailStatus, setDetailStatus] = useState<'new' | 'under_review' | 'approved' | 'rejected'>('new');
  const [detailNotes, setDetailNotes] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [signedDocs, setSignedDocs] = useState<Record<string, SignedDocInfo>>({});

  // Delete Confirmation Modal
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Admission Settings & Window State
  const [settingsRaw, setSettingsRaw] = useState<AdmissionSettings | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [isAdmissionOpen, setIsAdmissionOpen] = useState<boolean | null>(null);
  const [admissionStatus, setAdmissionStatus] = useState<'open' | 'paused'>('open');
  const [opensAtInput, setOpensAtInput] = useState('');
  const [closesAtInput, setClosesAtInput] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const loadAdmissionSettings = async () => {
    setSettingsLoading(true);
    try {
      const [openRes, settings] = await Promise.all([
        supabase.rpc('is_admission_open'),
        fetchAdmissionSettings(),
      ]);

      setIsAdmissionOpen(Boolean(openRes.data));
      if (settings) {
        setSettingsRaw(settings);
        setAdmissionStatus(settings.status || 'open');
        setOpensAtInput(isoToIstInput(settings.opens_at));
        setClosesAtInput(isoToIstInput(settings.closes_at));
      }
    } catch (err: any) {
      console.error('Error loading admission settings:', err);
      addToast({
        type: 'error',
        title: 'Settings Error',
        message: err.message || 'Could not load admission settings.',
      });
    } finally {
      setSettingsLoading(false);
    }
  };

  const handleSaveSettings = async () => {
    setValidationError(null);

    const opensIso = istInputToIso(opensAtInput);
    const closesIso = istInputToIso(closesAtInput);

    if (opensIso && closesIso) {
      const opensTime = new Date(opensIso).getTime();
      const closesTime = new Date(closesIso).getTime();
      if (closesTime <= opensTime) {
        setValidationError('Closing time must be after opening time.');
        addToast({
          type: 'error',
          title: 'Validation Error',
          message: 'Closing time must be after opening time.',
        });
        return;
      }
    }

    setSettingsSaving(true);
    try {
      const updated = await updateAdmissionSettings({
        status: admissionStatus,
        opens_at: opensIso,
        closes_at: closesIso,
      });

      setSettingsRaw(updated);
      const { data: openData } = await supabase.rpc('is_admission_open');
      setIsAdmissionOpen(Boolean(openData));

      addToast({
        type: 'success',
        title: 'Admission Window Saved',
        message: 'Admission settings and schedule updated successfully.',
      });
    } catch (err: any) {
      console.error('Error saving admission settings:', err);
      addToast({
        type: 'error',
        title: 'Update Failed',
        message: err.message || 'Could not update admission settings in database.',
      });
    } finally {
      setSettingsSaving(false);
    }
  };

  const renderWindowStateBadge = () => {
    if (settingsLoading) {
      return <Badge variant="neutral" size="sm">Checking status...</Badge>;
    }

    if (settingsRaw?.status === 'paused') {
      return (
        <Badge variant="warning" size="sm" className="font-bold">
          Paused by admin
        </Badge>
      );
    }

    if (isAdmissionOpen) {
      return (
        <Badge variant="success" size="sm" className="font-bold">
          Accepting applications
        </Badge>
      );
    }

    const now = Date.now();
    const opensTime = settingsRaw?.opens_at ? new Date(settingsRaw.opens_at).getTime() : null;
    const closesTime = settingsRaw?.closes_at ? new Date(settingsRaw.closes_at).getTime() : null;

    if (opensTime && opensTime > now) {
      return (
        <Badge variant="accent" size="sm" className="font-bold">
          Scheduled to open on {formatIstDate(settingsRaw?.opens_at)}
        </Badge>
      );
    }

    if (closesTime && closesTime <= now) {
      return (
        <Badge variant="neutral" size="sm" className="font-bold">
          Closed (time ended on {formatIstDate(settingsRaw?.closes_at)})
        </Badge>
      );
    }

    return (
      <Badge variant="neutral" size="sm" className="font-bold">
        Closed
      </Badge>
    );
  };

  useEffect(() => {
    loadAdmissionSettings();
    const unsub = subscribeAdmissionSettingsChange(() => {
      loadAdmissionSettings();
    });
    return unsub;
  }, []);

  // Fetch distinct session years for filter
  const fetchSessionYears = async () => {
    try {
      const { data, error } = await supabase
        .from('admission_applications')
        .select('session_year')
        .order('session_year', { ascending: false });

      if (error) {
        console.warn('Could not fetch distinct session years:', error);
        return;
      }
      if (data) {
        const unique = Array.from(new Set(data.map((d) => d.session_year).filter(Boolean)));
        setAvailableSessions(unique);
      }
    } catch (e) {
      console.warn('Error querying session years:', e);
    }
  };

  // Fetch Applications with server-side filters & pagination
  const fetchApplications = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);

    try {
      let query = supabase
        .from('admission_applications')
        .select('*', { count: 'exact' });

      // Apply course filter
      if (courseFilter !== 'all') {
        query = query.eq('course', courseFilter);
      }

      // Apply session year filter
      if (sessionFilter !== 'all') {
        query = query.eq('session_year', sessionFilter);
      }

      // Apply status filter
      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter);
      }

      // Apply search query (applicant name or mobile)
      const q = searchQuery.trim();
      if (q) {
        query = query.or(`first_name.ilike.%${q}%,surname.ilike.%${q}%,mobile.ilike.%${q}%`);
      }

      // Order newest first
      query = query.order('created_at', { ascending: false });

      // Pagination
      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;
      query = query.range(from, to);

      const { data, count, error } = await query;

      if (error) throw error;

      setApplications(data || []);
      setTotalCount(count || 0);
    } catch (err: any) {
      console.error('Fetch admission applications error:', err);
      const msg = err?.message || 'Could not load admission applications.';
      setFetchError(msg);
      addToast({
        type: 'error',
        title: 'Error Loading Applications',
        message: msg,
      });
    } finally {
      setIsLoading(false);
    }
  }, [courseFilter, sessionFilter, statusFilter, searchQuery, page, addToast]);

  useEffect(() => {
    fetchSessionYears();
  }, []);

  useEffect(() => {
    fetchApplications();
  }, [fetchApplications]);

  // Reset page when filters change
  const handleFilterChange = (setter: React.Dispatch<React.SetStateAction<string>>) => (e: React.ChangeEvent<HTMLSelectElement>) => {
    setter(e.target.value);
    setPage(1);
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
    setPage(1);
  };

  // Aadhaar Masking Utility
  const maskAadhaar = (aadhaar?: string | null) => {
    if (!aadhaar) return '—';
    const clean = aadhaar.replace(/\D/g, '');
    if (clean.length < 4) return '••••';
    return `•••• •••• ${clean.slice(-4)}`;
  };

  // Generate signed URL for a specific document
  const loadSingleSignedUrl = async (key: string, path: string) => {
    if (!path) return;
    setSignedDocs((prev) => ({
      ...prev,
      [key]: { ...prev[key], loading: true, error: undefined, url: prev[key]?.url || '', expiresAt: prev[key]?.expiresAt || 0 },
    }));

    try {
      const { data, error } = await supabase.storage
        .from('admission-docs')
        .createSignedUrl(path, 300); // 300 seconds (5 minutes)

      if (error) throw error;

      if (data?.signedUrl) {
        setSignedDocs((prev) => ({
          ...prev,
          [key]: {
            url: data.signedUrl,
            expiresAt: Date.now() + 295 * 1000,
            loading: false,
          },
        }));
      } else {
        throw new Error('No signed URL returned by storage service.');
      }
    } catch (err: any) {
      console.error(`Error creating signed URL for ${key}:`, err);
      setSignedDocs((prev) => ({
        ...prev,
        [key]: {
          url: '',
          error: err?.message || 'Failed to generate secure link.',
          expiresAt: 0,
          loading: false,
        },
      }));
    }
  };

  // Load all signed URLs when opening detail modal
  const openDetailModal = async (app: AdmissionApplication) => {
    setSelectedApp(app);
    setDetailStatus(app.status);
    setDetailNotes(app.admin_notes || '');
    setSignedDocs({});

    const docs = [
      { key: 'highschool_marksheet', path: app.highschool_marksheet_path },
      { key: 'highschool_certificate', path: app.highschool_certificate_path },
      { key: 'intermediate_marksheet', path: app.intermediate_marksheet_path },
      { key: 'intermediate_certificate', path: app.intermediate_certificate_path },
      { key: 'photo', path: app.photo_path },
      { key: 'signature', path: app.signature_path },
    ];

    // Concurrently generate signed URLs for present paths
    for (const doc of docs) {
      if (doc.path) {
        loadSingleSignedUrl(doc.key, doc.path);
      }
    }
  };

  // Update Status & Notes with verification
  const handleUpdateApplication = async () => {
    if (!selectedApp) return;
    setIsUpdating(true);

    try {
      const { data, error } = await supabase
        .from('admission_applications')
        .update({
          status: detailStatus,
          admin_notes: detailNotes.trim() || null,
        })
        .eq('id', selectedApp.id)
        .select();

      if (error) throw error;

      if (!data || data.length === 0) {
        throw new Error('Update failed: Record was not updated in database. Please check permissions.');
      }

      addToast({
        type: 'success',
        title: 'Application Updated',
        message: `Status updated to "${detailStatus}" and admin notes saved.`,
      });

      setSelectedApp(data[0]);
      await fetchApplications();
    } catch (err: any) {
      console.error('Update admission application error:', err);
      addToast({
        type: 'error',
        title: 'Update Failed',
        message: err?.message || 'Could not update application.',
      });
    } finally {
      setIsUpdating(false);
    }
  };

  // Delete Application and Associated Storage Files
  const handleDeleteApplication = async () => {
    if (!selectedApp) return;
    setIsDeleting(true);

    try {
      const pathsToRemove = [
        selectedApp.highschool_marksheet_path,
        selectedApp.highschool_certificate_path,
        selectedApp.intermediate_marksheet_path,
        selectedApp.intermediate_certificate_path,
        selectedApp.photo_path,
        selectedApp.signature_path,
      ].filter(Boolean);

      // 1. Remove storage files
      if (pathsToRemove.length > 0) {
        const { error: storageError } = await supabase.storage
          .from('admission-docs')
          .remove(pathsToRemove);

        if (storageError) {
          console.warn('Warning: Could not remove one or more storage files:', storageError);
        }
      }

      // 2. Delete database record
      const { error: dbError } = await supabase
        .from('admission_applications')
        .delete()
        .eq('id', selectedApp.id);

      if (dbError) throw dbError;

      addToast({
        type: 'success',
        title: 'Application Deleted',
        message: `Application CNS-${selectedApp.id.slice(0, 8).toUpperCase()} was permanently removed.`,
      });

      setIsDeleteModalOpen(false);
      setSelectedApp(null);
      await fetchApplications();
      await fetchSessionYears();
    } catch (err: any) {
      console.error('Delete application error:', err);
      addToast({
        type: 'error',
        title: 'Deletion Failed',
        message: err?.message || 'Could not delete application.',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  // Export current filtered results to CSV (Aadhaar & file paths strictly omitted)
  const handleExportCSV = async () => {
    setIsExporting(true);
    try {
      let query = supabase
        .from('admission_applications')
        .select('*');

      if (courseFilter !== 'all') {
        query = query.eq('course', courseFilter);
      }
      if (sessionFilter !== 'all') {
        query = query.eq('session_year', sessionFilter);
      }
      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter);
      }
      const q = searchQuery.trim();
      if (q) {
        query = query.or(`first_name.ilike.%${q}%,surname.ilike.%${q}%,mobile.ilike.%${q}%`);
      }

      query = query.order('created_at', { ascending: false });

      const { data, error } = await query;

      if (error) throw error;

      if (!data || data.length === 0) {
        addToast({
          type: 'warning',
          title: 'No Data to Export',
          message: 'There are no applications matching the current filter criteria.',
        });
        return;
      }

      const headers = [
        'Reference ID',
        'Submission Date',
        'Session Year',
        'Course',
        'Candidate First Name',
        'Candidate Surname',
        'Father Name',
        'Mother Name',
        'Date of Birth',
        'Gender',
        'Caste Category',
        'Freedom Fighter Dependant',
        'Physically Handicapped',
        'Intermediate Stream',
        'Intermediate Board',
        'Intermediate Subjects',
        'English Option',
        'Intermediate Percentage',
        'Mobile Phone',
        'Email Address',
        'Residential Address',
        'Pincode',
        'District',
        'State',
        'Country',
        'High School Roll No',
        'High School Year',
        'Intermediate Roll No',
        'Intermediate Year',
        'Application Status',
        'Admin Notes',
      ];

      const escapeCell = (val: any) => {
        if (val === null || val === undefined) return '""';
        const str = String(val).replace(/"/g, '""');
        return `"${str}"`;
      };

      const rows = [
        headers.join(','),
        ...data.map((r) => [
          escapeCell(`CNS-${r.id.slice(0, 8).toUpperCase()}`),
          escapeCell(new Date(r.created_at).toLocaleString('en-IN')),
          escapeCell(r.session_year),
          escapeCell(r.course),
          escapeCell(r.first_name),
          escapeCell(r.surname || ''),
          escapeCell(r.father_name),
          escapeCell(r.mother_name),
          escapeCell(r.dob),
          escapeCell(r.gender),
          escapeCell(r.caste),
          escapeCell(r.freedom_fighter_dependant ? 'Yes' : 'No'),
          escapeCell(r.handicapped ? 'Yes' : 'No'),
          escapeCell(r.intermediate_stream),
          escapeCell(r.intermediate_board),
          escapeCell(Array.isArray(r.intermediate_subjects) ? r.intermediate_subjects.join('; ') : r.intermediate_subjects || ''),
          escapeCell(r.english_option || 'N/A'),
          escapeCell(r.intermediate_percentage),
          escapeCell(r.mobile),
          escapeCell(r.email || ''),
          escapeCell(r.address),
          escapeCell(r.pincode),
          escapeCell(r.district),
          escapeCell(r.state),
          escapeCell(r.country),
          escapeCell(r.highschool_roll_no),
          escapeCell(r.highschool_year),
          escapeCell(r.intermediate_roll_no),
          escapeCell(r.intermediate_year),
          escapeCell(r.status),
          escapeCell(r.admin_notes || ''),
        ].join(','))
      ];

      const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `cns_admission_applications_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      addToast({
        type: 'success',
        title: 'Export Completed',
        message: `Successfully exported ${data.length} records. (Aadhaar & file paths omitted for privacy).`,
      });
    } catch (err: any) {
      console.error('CSV export failed:', err);
      addToast({
        type: 'error',
        title: 'Export Failed',
        message: err?.message || 'Could not export applications to CSV.',
      });
    } finally {
      setIsExporting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'new':
        return <Badge variant="accent">New</Badge>;
      case 'under_review':
        return <Badge variant="warning">Under Review</Badge>;
      case 'approved':
        return <Badge variant="success">Approved</Badge>;
      case 'rejected':
        return <Badge variant="neutral">Rejected</Badge>;
      default:
        return <Badge variant="neutral">{status}</Badge>;
    }
  };

  const totalPages = Math.ceil(totalCount / pageSize) || 1;

  return (
    <div className="space-y-6">
      <SEO
        title="Admin - Admission Applications"
        description="Review, process, and manage student admission applications for C.N.S. Paramedical and Nursing College."
      />

      {/* Header and Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border-subtle">
        <div>
          <div className="flex items-center gap-2">
            <GraduationCap className="w-6 h-6 text-brand" />
            <h1 className="text-2xl font-extrabold text-navy">
              Online Admission Applications
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-ink-muted mt-1">
            Review submitted forms, verify academic marksheets and certificates, and update candidate statuses.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            onClick={fetchApplications}
            isLoading={isLoading}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={handleExportCSV}
            isLoading={isExporting}
            leftIcon={<Download className="w-3.5 h-3.5" />}
          >
            Export Filtered CSV
          </Button>
        </div>
      </div>

      {/* Application Window & Schedule Card */}
      <Card padding="lg" variant="default" className="shadow-xs border-l-4 border-l-brand">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border-subtle">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Clock className="w-5 h-5 text-brand" />
              <h2 className="text-lg font-bold text-navy">Application Window</h2>
              {renderWindowStateBadge()}
            </div>
            <p className="text-xs text-ink-muted mt-1">
              Control student admission access. Scheduled times take effect automatically; no action needed when the time arrives.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant={admissionStatus === 'open' ? 'secondary' : 'primary'}
              size="sm"
              onClick={() => setAdmissionStatus((prev) => (prev === 'open' ? 'paused' : 'open'))}
              leftIcon={
                admissionStatus === 'open' ? (
                  <Pause className="w-4 h-4 text-amber-500" />
                ) : (
                  <Play className="w-4 h-4 text-emerald-500" />
                )
              }
            >
              {admissionStatus === 'open' ? 'Pause Admissions' : 'Resume Admissions'}
            </Button>
          </div>
        </div>

        {/* Date Time Controls */}
        <div className="pt-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Opens At */}
            <div className="bg-surface-light p-3.5 rounded-lg border border-border-subtle">
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="window-opens-at" className="text-xs font-bold text-ink flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-brand" />
                  <span>Opens at (India Standard Time)</span>
                </label>
                {opensAtInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpensAtInput('');
                      setValidationError(null);
                    }}
                    className="text-2xs font-semibold text-status-error hover:underline flex items-center gap-1"
                  >
                    <XCircle className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
              <input
                type="datetime-local"
                id="window-opens-at"
                value={opensAtInput}
                onChange={(e) => {
                  setOpensAtInput(e.target.value);
                  setValidationError(null);
                }}
                className="w-full text-xs font-mono p-2 rounded border border-border bg-surface text-ink focus-ring"
              />
              <span className="text-3xs text-ink-muted mt-1 block">
                {opensAtInput
                  ? `IST: ${formatIstDate(istInputToIso(opensAtInput))}`
                  : 'No opening schedule set (opens immediately when status is open).'}
              </span>
            </div>

            {/* Closes At */}
            <div className="bg-surface-light p-3.5 rounded-lg border border-border-subtle">
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="window-closes-at" className="text-xs font-bold text-ink flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-brand" />
                  <span>Closes at (India Standard Time)</span>
                </label>
                {closesAtInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setClosesAtInput('');
                      setValidationError(null);
                    }}
                    className="text-2xs font-semibold text-status-error hover:underline flex items-center gap-1"
                  >
                    <XCircle className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
              <input
                type="datetime-local"
                id="window-closes-at"
                value={closesAtInput}
                onChange={(e) => {
                  setClosesAtInput(e.target.value);
                  setValidationError(null);
                }}
                className="w-full text-xs font-mono p-2 rounded border border-border bg-surface text-ink focus-ring"
              />
              <span className="text-3xs text-ink-muted mt-1 block">
                {closesAtInput
                  ? `IST: ${formatIstDate(istInputToIso(closesAtInput))}`
                  : 'No closing schedule set (remains open until manually paused).'}
              </span>
            </div>
          </div>

          {validationError && (
            <div className="p-2.5 rounded bg-status-error/10 border border-status-error/30 text-status-error text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <p className="text-2xs text-ink-muted italic">
              Scheduled times take effect automatically; no action needed when the time arrives.
            </p>

            <Button
              type="button"
              variant="accent"
              size="sm"
              onClick={handleSaveSettings}
              isLoading={settingsSaving}
              leftIcon={<Save className="w-3.5 h-3.5" />}
            >
              Save Window Settings
            </Button>
          </div>
        </div>
      </Card>

      {/* Filter Toolbar */}
      <Card padding="md" variant="default" className="shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Search Box */}
          <div className="relative">
            <label htmlFor="admissions-search" className="block text-xs font-semibold text-ink-muted mb-1">
              Search by Name or Mobile
            </label>
            <div className="relative">
              <input
                id="admissions-search"
                type="text"
                value={searchQuery}
                onChange={handleSearchChange}
                placeholder="Candidate name or 10-digit mobile..."
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-lg border border-border bg-surface text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all"
              />
              <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* Course Filter */}
          <div>
            <label htmlFor="filter-course" className="block text-xs font-semibold text-ink-muted mb-1">
              Course
            </label>
            <select
              id="filter-course"
              value={courseFilter}
              onChange={handleFilterChange(setCourseFilter)}
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-border bg-surface text-ink focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent"
            >
              <option value="all">All Courses</option>
              <option value="ANM">ANM</option>
              <option value="GNM">GNM</option>
              <option value="B.Sc. Nursing">B.Sc. Nursing</option>
            </select>
          </div>

          {/* Session Year Filter */}
          <div>
            <label htmlFor="filter-session" className="block text-xs font-semibold text-ink-muted mb-1">
              Session Year
            </label>
            <select
              id="filter-session"
              value={sessionFilter}
              onChange={handleFilterChange(setSessionFilter)}
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-border bg-surface text-ink focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent"
            >
              <option value="all">All Academic Sessions</option>
              {availableSessions.map((session) => (
                <option key={session} value={session}>
                  {session}
                </option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div>
            <label htmlFor="filter-status" className="block text-xs font-semibold text-ink-muted mb-1">
              Application Status
            </label>
            <select
              id="filter-status"
              value={statusFilter}
              onChange={handleFilterChange(setStatusFilter)}
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-border bg-surface text-ink focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent"
            >
              <option value="all">All Statuses</option>
              <option value="new">New</option>
              <option value="under_review">Under Review</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
        </div>

        {/* Filter Summary & Total Count */}
        <div className="mt-3 pt-3 border-t border-border-subtle flex flex-wrap items-center justify-between text-xs text-ink-muted gap-2">
          <div>
            Showing {applications.length > 0 ? (page - 1) * pageSize + 1 : 0} –{' '}
            {Math.min(page * pageSize, totalCount)} of{' '}
            <span className="font-bold text-navy">{totalCount}</span> total matching applications
          </div>
          {(courseFilter !== 'all' || sessionFilter !== 'all' || statusFilter !== 'all' || searchQuery.trim()) && (
            <button
              onClick={() => {
                setCourseFilter('all');
                setSessionFilter('all');
                setStatusFilter('all');
                setSearchQuery('');
                setPage(1);
              }}
              className="text-brand hover:underline font-semibold"
            >
              Clear all filters
            </button>
          )}
        </div>
      </Card>

      {/* Error Banner */}
      {fetchError && (
        <div className="p-4 rounded-lg bg-status-danger-soft text-status-danger border border-status-danger/30 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold">Failed to load applications from database</p>
            <p className="text-xs mt-0.5">{fetchError}</p>
          </div>
        </div>
      )}

      {/* Table Container - Mobile-first horizontal scroll */}
      <Card padding="none" variant="default" className="shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[850px]">
            <thead>
              <tr className="bg-surface-muted/60 border-b border-border text-[11px] font-bold text-ink-muted uppercase tracking-wider">
                <th scope="col" className="py-3 px-4">Reference</th>
                <th scope="col" className="py-3 px-4">Applied Date</th>
                <th scope="col" className="py-3 px-4">Applicant Name</th>
                <th scope="col" className="py-3 px-4">Course</th>
                <th scope="col" className="py-3 px-4">Session</th>
                <th scope="col" className="py-3 px-4">Mobile</th>
                <th scope="col" className="py-3 px-4">Aadhaar</th>
                <th scope="col" className="py-3 px-4">Inter %</th>
                <th scope="col" className="py-3 px-4">Status</th>
                <th scope="col" className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle text-xs sm:text-sm text-ink">
              {isLoading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="py-4 px-4"><Skeleton variant="text" className="h-4 w-20" /></td>
                    <td className="py-4 px-4"><Skeleton variant="text" className="h-4 w-24" /></td>
                    <td className="py-4 px-4"><Skeleton variant="text" className="h-4 w-32" /></td>
                    <td className="py-4 px-4"><Skeleton variant="text" className="h-4 w-20" /></td>
                    <td className="py-4 px-4"><Skeleton variant="text" className="h-4 w-16" /></td>
                    <td className="py-4 px-4"><Skeleton variant="text" className="h-4 w-24" /></td>
                    <td className="py-4 px-4"><Skeleton variant="text" className="h-4 w-24" /></td>
                    <td className="py-4 px-4"><Skeleton variant="text" className="h-4 w-12" /></td>
                    <td className="py-4 px-4"><Skeleton variant="text" className="h-5 w-16 rounded-full" /></td>
                    <td className="py-4 px-4 text-right"><Skeleton variant="text" className="h-7 w-20 ml-auto rounded" /></td>
                  </tr>
                ))
              ) : applications.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-ink-muted">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <GraduationCap className="w-10 h-10 text-border stroke-[1.5]" />
                      <p className="text-sm font-bold text-ink">No admission applications found</p>
                      <p className="text-xs text-ink-muted max-w-sm">
                        {searchQuery || courseFilter !== 'all' || sessionFilter !== 'all' || statusFilter !== 'all'
                          ? 'Try adjusting your search query or filter options above.'
                          : 'No student has submitted an online application yet.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                applications.map((app) => (
                  <tr
                    key={app.id}
                    className="hover:bg-brand-faint/30 transition-colors cursor-pointer group"
                    onClick={() => openDetailModal(app)}
                  >
                    {/* Reference ID */}
                    <td className="py-3 px-4 font-mono font-bold text-brand group-hover:underline whitespace-nowrap">
                      CNS-{app.id.slice(0, 8).toUpperCase()}
                    </td>

                    {/* Applied Date */}
                    <td className="py-3 px-4 text-ink-muted whitespace-nowrap text-xs">
                      {new Date(app.created_at).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>

                    {/* Applicant Name */}
                    <td className="py-3 px-4 font-semibold text-navy">
                      {app.first_name} {app.surname || ''}
                    </td>

                    {/* Course */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-medium text-ink bg-surface-muted px-2 py-0.5 rounded text-xs">
                        {app.course}
                      </span>
                    </td>

                    {/* Session */}
                    <td className="py-3 px-4 text-ink-muted whitespace-nowrap text-xs font-mono">
                      {app.session_year}
                    </td>

                    {/* Mobile */}
                    <td className="py-3 px-4 font-mono text-xs whitespace-nowrap">
                      <a
                        href={`tel:${app.mobile}`}
                        onClick={(e) => e.stopPropagation()}
                        className="text-ink hover:text-brand"
                      >
                        {app.mobile}
                      </a>
                    </td>

                    {/* Aadhaar (Masked) */}
                    <td className="py-3 px-4 font-mono text-xs text-ink-muted whitespace-nowrap">
                      {maskAadhaar(app.aadhaar_no)}
                    </td>

                    {/* Intermediate Percentage */}
                    <td className="py-3 px-4 font-bold text-navy whitespace-nowrap">
                      {app.intermediate_percentage}%
                    </td>

                    {/* Status Badge */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      {getStatusBadge(app.status)}
                    </td>

                    {/* Actions */}
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDetailModal(app);
                        }}
                        leftIcon={<Eye className="w-3.5 h-3.5" />}
                      >
                        Details
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Toolbar */}
        <div className="bg-surface-muted/40 px-4 py-3 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-ink-muted">
          <div>
            Page <span className="font-bold text-navy">{page}</span> of{' '}
            <span className="font-bold text-navy">{totalPages}</span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || isLoading}
              leftIcon={<ChevronLeft className="w-4 h-4" />}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || isLoading}
              rightIcon={<ChevronRight className="w-4 h-4" />}
            >
              Next
            </Button>
          </div>
        </div>
      </Card>

      {/* Detail Modal / Drawer */}
      {selectedApp && (
        <Modal
          isOpen={Boolean(selectedApp)}
          onClose={() => setSelectedApp(null)}
          title={`Application CNS-${selectedApp.id.slice(0, 8).toUpperCase()}`}
          description={`Submitted on ${new Date(selectedApp.created_at).toLocaleString('en-IN')}`}
          size="xl"
        >
          <div className="space-y-6 max-h-[75vh] overflow-y-auto pr-1">
            {/* Top Quick Summary Bar */}
            <div className="p-4 rounded-xl bg-surface-muted/60 border border-border-subtle flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                {getStatusBadge(selectedApp.status)}
                <span className="text-sm font-bold text-navy">
                  Course: {selectedApp.course} ({selectedApp.session_year})
                </span>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsDeleteModalOpen(true)}
                  className="text-status-danger border-status-danger/30 hover:bg-status-danger-soft"
                  leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                >
                  Delete Application
                </Button>
              </div>
            </div>

            {/* Section 1: Candidate Personal Details */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-ink-muted uppercase tracking-wider pb-1 border-b border-border-subtle">
                1. Candidate Personal Information
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                <div className="p-2.5 rounded bg-surface border border-border-subtle">
                  <span className="text-ink-muted block text-[10px] uppercase font-semibold">Candidate Name</span>
                  <span className="font-bold text-ink text-sm">
                    {selectedApp.first_name} {selectedApp.surname || ''}
                  </span>
                </div>

                <div className="p-2.5 rounded bg-surface border border-border-subtle">
                  <span className="text-ink-muted block text-[10px] uppercase font-semibold">Father's Name</span>
                  <span className="font-semibold text-ink">{selectedApp.father_name}</span>
                </div>

                <div className="p-2.5 rounded bg-surface border border-border-subtle">
                  <span className="text-ink-muted block text-[10px] uppercase font-semibold">Mother's Name</span>
                  <span className="font-semibold text-ink">{selectedApp.mother_name}</span>
                </div>

                <div className="p-2.5 rounded bg-surface border border-border-subtle">
                  <span className="text-ink-muted block text-[10px] uppercase font-semibold">Date of Birth</span>
                  <span className="font-semibold text-ink">{selectedApp.dob}</span>
                </div>

                <div className="p-2.5 rounded bg-surface border border-border-subtle">
                  <span className="text-ink-muted block text-[10px] uppercase font-semibold">Gender</span>
                  <span className="font-semibold text-ink">{selectedApp.gender}</span>
                </div>

                <div className="p-2.5 rounded bg-surface border border-border-subtle">
                  <span className="text-ink-muted block text-[10px] uppercase font-semibold">Social Category / Caste</span>
                  <span className="font-semibold text-ink">{selectedApp.caste}</span>
                </div>

                <div className="p-2.5 rounded bg-surface border border-border-subtle">
                  <span className="text-ink-muted block text-[10px] uppercase font-semibold">Freedom Fighter Dependant</span>
                  <span className="font-semibold text-ink">
                    {selectedApp.freedom_fighter_dependant ? 'Yes (Applicable)' : 'No'}
                  </span>
                </div>

                <div className="p-2.5 rounded bg-surface border border-border-subtle">
                  <span className="text-ink-muted block text-[10px] uppercase font-semibold">Physically Handicapped</span>
                  <span className="font-semibold text-ink">
                    {selectedApp.handicapped ? 'Yes (Applicable)' : 'No'}
                  </span>
                </div>

                {/* Full Aadhaar number shown only inside detail modal */}
                <div className="p-2.5 rounded bg-surface border border-border-subtle">
                  <span className="text-ink-muted block text-[10px] uppercase font-semibold">Aadhaar Card Number</span>
                  <span className="font-mono font-bold text-ink">
                    {selectedApp.aadhaar_no || 'Not Provided'}
                  </span>
                </div>
              </div>
            </div>

            {/* Section 2: Contact & Address */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-ink-muted uppercase tracking-wider pb-1 border-b border-border-subtle">
                2. Contact & Address Details
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                <div className="p-2.5 rounded bg-surface border border-border-subtle">
                  <span className="text-ink-muted block text-[10px] uppercase font-semibold">Mobile Number</span>
                  <a href={`tel:${selectedApp.mobile}`} className="font-mono font-bold text-brand hover:underline">
                    {selectedApp.mobile}
                  </a>
                </div>

                <div className="p-2.5 rounded bg-surface border border-border-subtle">
                  <span className="text-ink-muted block text-[10px] uppercase font-semibold">Email Address</span>
                  <span className="font-medium text-ink">{selectedApp.email || 'Not Provided'}</span>
                </div>

                <div className="p-2.5 rounded bg-surface border border-border-subtle">
                  <span className="text-ink-muted block text-[10px] uppercase font-semibold">Pincode</span>
                  <span className="font-mono font-bold text-ink">{selectedApp.pincode}</span>
                </div>

                <div className="p-2.5 rounded bg-surface border border-border-subtle sm:col-span-2 md:col-span-3">
                  <span className="text-ink-muted block text-[10px] uppercase font-semibold">Full Residential Address</span>
                  <span className="font-medium text-ink">
                    {selectedApp.address}, {selectedApp.district}, {selectedApp.state} – {selectedApp.pincode} ({selectedApp.country})
                  </span>
                </div>
              </div>
            </div>

            {/* Section 3: Intermediate & Academic History */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-ink-muted uppercase tracking-wider pb-1 border-b border-border-subtle">
                3. Academic Qualification & Examination Details
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                <div className="p-2.5 rounded bg-surface border border-border-subtle">
                  <span className="text-ink-muted block text-[10px] uppercase font-semibold">Intermediate Stream</span>
                  <span className="font-bold text-ink">{selectedApp.intermediate_stream}</span>
                </div>

                <div className="p-2.5 rounded bg-surface border border-border-subtle">
                  <span className="text-ink-muted block text-[10px] uppercase font-semibold">Intermediate Board</span>
                  <span className="font-semibold text-ink">{selectedApp.intermediate_board}</span>
                </div>

                <div className="p-2.5 rounded bg-surface border border-border-subtle">
                  <span className="text-ink-muted block text-[10px] uppercase font-semibold">Intermediate Percentage</span>
                  <span className="font-extrabold text-navy text-sm">{selectedApp.intermediate_percentage}%</span>
                </div>

                <div className="p-2.5 rounded bg-surface border border-border-subtle">
                  <span className="text-ink-muted block text-[10px] uppercase font-semibold">English Subject Option</span>
                  <span className="font-semibold text-ink">{selectedApp.english_option || 'None specified'}</span>
                </div>

                <div className="p-2.5 rounded bg-surface border border-border-subtle sm:col-span-2">
                  <span className="text-ink-muted block text-[10px] uppercase font-semibold">Intermediate Subjects</span>
                  <span className="font-medium text-ink">
                    {Array.isArray(selectedApp.intermediate_subjects)
                      ? selectedApp.intermediate_subjects.join(', ')
                      : selectedApp.intermediate_subjects}
                  </span>
                </div>

                <div className="p-2.5 rounded bg-surface border border-border-subtle">
                  <span className="text-ink-muted block text-[10px] uppercase font-semibold">High School (10th) Roll No</span>
                  <span className="font-mono font-bold text-ink">{selectedApp.highschool_roll_no}</span>
                </div>

                <div className="p-2.5 rounded bg-surface border border-border-subtle">
                  <span className="text-ink-muted block text-[10px] uppercase font-semibold">High School Passing Year</span>
                  <span className="font-mono font-bold text-ink">{selectedApp.highschool_year}</span>
                </div>

                <div className="p-2.5 rounded bg-surface border border-border-subtle">
                  <span className="text-ink-muted block text-[10px] uppercase font-semibold">Intermediate (12th) Roll No</span>
                  <span className="font-mono font-bold text-ink">{selectedApp.intermediate_roll_no}</span>
                </div>

                <div className="p-2.5 rounded bg-surface border border-border-subtle">
                  <span className="text-ink-muted block text-[10px] uppercase font-semibold">Intermediate Passing Year</span>
                  <span className="font-mono font-bold text-ink">{selectedApp.intermediate_year}</span>
                </div>
              </div>
            </div>

            {/* Section 4: 6 Document Verification with Signed URLs */}
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-1 border-b border-border-subtle">
                <h4 className="text-xs font-bold text-ink-muted uppercase tracking-wider">
                  4. Uploaded Verification Documents (Private Storage Bucket)
                </h4>
                <span className="text-[11px] text-ink-muted">
                  Signed links valid for 5 min
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 1. Applicant Photograph */}
                <div className="p-3 rounded-lg bg-surface border border-border-subtle flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-navy flex items-center gap-1.5">
                        <ImageIcon className="w-4 h-4 text-brand" />
                        Applicant Photograph
                      </span>
                      {selectedApp.photo_path && (
                        <button
                          type="button"
                          onClick={() => loadSingleSignedUrl('photo', selectedApp.photo_path)}
                          className="text-[11px] text-brand hover:underline font-semibold flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" /> Refresh
                        </button>
                      )}
                    </div>

                    {signedDocs['photo']?.loading ? (
                      <div className="h-40 flex items-center justify-center bg-surface-muted rounded">
                        <Skeleton variant="text" className="w-24 h-4" />
                      </div>
                    ) : signedDocs['photo']?.url ? (
                      <div className="flex flex-col items-center p-2 bg-surface-muted/50 rounded border border-border-subtle">
                        <img
                          src={signedDocs['photo'].url}
                          alt="Applicant Photograph"
                          className="h-36 max-w-full object-contain rounded border border-border shadow-xs"
                        />
                      </div>
                    ) : (
                      <p className="text-xs text-status-danger py-4 text-center">
                        {signedDocs['photo']?.error || 'Document not available or expired.'}
                      </p>
                    )}
                  </div>

                  {signedDocs['photo']?.url && (
                    <div className="mt-3 pt-2 border-t border-border-subtle flex justify-end">
                      <a
                        href={signedDocs['photo'].url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-bold text-brand hover:underline flex items-center gap-1"
                      >
                        Open Image in New Tab <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  )}
                </div>

                {/* 2. Applicant Signature */}
                <div className="p-3 rounded-lg bg-surface border border-border-subtle flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-navy flex items-center gap-1.5">
                        <ImageIcon className="w-4 h-4 text-brand" />
                        Applicant Signature
                      </span>
                      {selectedApp.signature_path && (
                        <button
                          type="button"
                          onClick={() => loadSingleSignedUrl('signature', selectedApp.signature_path)}
                          className="text-[11px] text-brand hover:underline font-semibold flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" /> Refresh
                        </button>
                      )}
                    </div>

                    {signedDocs['signature']?.loading ? (
                      <div className="h-40 flex items-center justify-center bg-surface-muted rounded">
                        <Skeleton variant="text" className="w-24 h-4" />
                      </div>
                    ) : signedDocs['signature']?.url ? (
                      <div className="flex flex-col items-center p-2 bg-surface-muted/50 rounded border border-border-subtle">
                        <img
                          src={signedDocs['signature'].url}
                          alt="Applicant Signature"
                          className="h-36 max-w-full object-contain rounded border border-border shadow-xs bg-white"
                        />
                      </div>
                    ) : (
                      <p className="text-xs text-status-danger py-4 text-center">
                        {signedDocs['signature']?.error || 'Document not available or expired.'}
                      </p>
                    )}
                  </div>

                  {signedDocs['signature']?.url && (
                    <div className="mt-3 pt-2 border-t border-border-subtle flex justify-end">
                      <a
                        href={signedDocs['signature'].url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-bold text-brand hover:underline flex items-center gap-1"
                      >
                        Open Image in New Tab <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  )}
                </div>

                {/* 3. High School Marksheet */}
                <div className="p-3 rounded-lg bg-surface border border-border-subtle flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-navy flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-brand" />
                        High School Marksheet
                      </span>
                      {selectedApp.highschool_marksheet_path && (
                        <button
                          type="button"
                          onClick={() => loadSingleSignedUrl('highschool_marksheet', selectedApp.highschool_marksheet_path)}
                          className="text-[11px] text-brand hover:underline font-semibold flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" /> Refresh
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-ink-muted font-mono truncate">
                      {selectedApp.highschool_marksheet_path}
                    </p>
                  </div>

                  <div className="mt-3 pt-2 border-t border-border-subtle flex items-center justify-between">
                    {signedDocs['highschool_marksheet']?.loading ? (
                      <span className="text-xs text-ink-muted">Generating link...</span>
                    ) : signedDocs['highschool_marksheet']?.url ? (
                      <a
                        href={signedDocs['highschool_marksheet'].url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-bold text-brand hover:underline flex items-center gap-1 ml-auto"
                      >
                        View Document <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <span className="text-xs text-status-danger">
                        {signedDocs['highschool_marksheet']?.error || 'Unavailable'}
                      </span>
                    )}
                  </div>
                </div>

                {/* 4. High School Certificate */}
                <div className="p-3 rounded-lg bg-surface border border-border-subtle flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-navy flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-brand" />
                        High School Certificate
                      </span>
                      {selectedApp.highschool_certificate_path && (
                        <button
                          type="button"
                          onClick={() => loadSingleSignedUrl('highschool_certificate', selectedApp.highschool_certificate_path)}
                          className="text-[11px] text-brand hover:underline font-semibold flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" /> Refresh
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-ink-muted font-mono truncate">
                      {selectedApp.highschool_certificate_path}
                    </p>
                  </div>

                  <div className="mt-3 pt-2 border-t border-border-subtle flex items-center justify-between">
                    {signedDocs['highschool_certificate']?.loading ? (
                      <span className="text-xs text-ink-muted">Generating link...</span>
                    ) : signedDocs['highschool_certificate']?.url ? (
                      <a
                        href={signedDocs['highschool_certificate'].url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-bold text-brand hover:underline flex items-center gap-1 ml-auto"
                      >
                        View Document <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <span className="text-xs text-status-danger">
                        {signedDocs['highschool_certificate']?.error || 'Unavailable'}
                      </span>
                    )}
                  </div>
                </div>

                {/* 5. Intermediate Marksheet */}
                <div className="p-3 rounded-lg bg-surface border border-border-subtle flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-navy flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-brand" />
                        Intermediate Marksheet
                      </span>
                      {selectedApp.intermediate_marksheet_path && (
                        <button
                          type="button"
                          onClick={() => loadSingleSignedUrl('intermediate_marksheet', selectedApp.intermediate_marksheet_path)}
                          className="text-[11px] text-brand hover:underline font-semibold flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" /> Refresh
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-ink-muted font-mono truncate">
                      {selectedApp.intermediate_marksheet_path}
                    </p>
                  </div>

                  <div className="mt-3 pt-2 border-t border-border-subtle flex items-center justify-between">
                    {signedDocs['intermediate_marksheet']?.loading ? (
                      <span className="text-xs text-ink-muted">Generating link...</span>
                    ) : signedDocs['intermediate_marksheet']?.url ? (
                      <a
                        href={signedDocs['intermediate_marksheet'].url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-bold text-brand hover:underline flex items-center gap-1 ml-auto"
                      >
                        View Document <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <span className="text-xs text-status-danger">
                        {signedDocs['intermediate_marksheet']?.error || 'Unavailable'}
                      </span>
                    )}
                  </div>
                </div>

                {/* 6. Intermediate Certificate */}
                <div className="p-3 rounded-lg bg-surface border border-border-subtle flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-navy flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-brand" />
                        Intermediate Certificate
                      </span>
                      {selectedApp.intermediate_certificate_path && (
                        <button
                          type="button"
                          onClick={() => loadSingleSignedUrl('intermediate_certificate', selectedApp.intermediate_certificate_path)}
                          className="text-[11px] text-brand hover:underline font-semibold flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" /> Refresh
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-ink-muted font-mono truncate">
                      {selectedApp.intermediate_certificate_path}
                    </p>
                  </div>

                  <div className="mt-3 pt-2 border-t border-border-subtle flex items-center justify-between">
                    {signedDocs['intermediate_certificate']?.loading ? (
                      <span className="text-xs text-ink-muted">Generating link...</span>
                    ) : signedDocs['intermediate_certificate']?.url ? (
                      <a
                        href={signedDocs['intermediate_certificate'].url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-bold text-brand hover:underline flex items-center gap-1 ml-auto"
                      >
                        View Document <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <span className="text-xs text-status-danger">
                        {signedDocs['intermediate_certificate']?.error || 'Unavailable'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Section 5: Admin Actions (Status & Notes) */}
            <div className="p-4 rounded-xl bg-surface-muted/40 border border-border-subtle space-y-4">
              <h4 className="text-xs font-bold text-ink-muted uppercase tracking-wider pb-1 border-b border-border-subtle">
                5. Admin Decision & Internal Notes
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
                <div>
                  <label htmlFor="detail-status" className="block text-xs font-bold text-navy mb-1">
                    Application Status
                  </label>
                  <select
                    id="detail-status"
                    value={detailStatus}
                    onChange={(e) => setDetailStatus(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-border bg-surface text-ink focus:outline-none focus:ring-2 focus:ring-brand font-semibold"
                  >
                    <option value="new">New</option>
                    <option value="under_review">Under Review</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <Textarea
                    id="detail-notes"
                    label="Admin Notes & Scrutiny Remarks"
                    value={detailNotes}
                    onChange={(e) => setDetailNotes(e.target.value)}
                    placeholder="Enter document verification remarks, fee status, or communication notes..."
                    rows={3}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <Button
                  variant="primary"
                  size="md"
                  onClick={handleUpdateApplication}
                  isLoading={isUpdating}
                  leftIcon={<CheckCircle2 className="w-4 h-4" />}
                >
                  Save Status & Notes
                </Button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Delete Confirmation Modal */}
      {isDeleteModalOpen && selectedApp && (
        <Modal
          isOpen={isDeleteModalOpen}
          onClose={() => setIsDeleteModalOpen(false)}
          title="Delete Admission Application"
          size="sm"
        >
          <div className="space-y-4">
            <div className="p-3 rounded-lg bg-status-danger-soft text-status-danger border border-status-danger/30 flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="text-xs">
                <p className="font-bold">Permanent Deletion Warning</p>
                <p className="mt-1">
                  Are you sure you want to delete application{' '}
                  <span className="font-mono font-bold">CNS-{selectedApp.id.slice(0, 8).toUpperCase()}</span> for{' '}
                  <span className="font-semibold">{selectedApp.first_name} {selectedApp.surname || ''}</span>?
                </p>
              </div>
            </div>

            <p className="text-xs text-ink-muted">
              This action will permanently delete all 6 uploaded documents from the secure storage bucket and remove the candidate's database record. This action cannot be reversed.
            </p>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-border-subtle">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setIsDeleteModalOpen(false)}
                disabled={isDeleting}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleDeleteApplication}
                isLoading={isDeleting}
                className="bg-status-danger hover:bg-status-danger/90 text-white border-transparent"
                leftIcon={<Trash2 className="w-3.5 h-3.5" />}
              >
                Permanently Delete
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
