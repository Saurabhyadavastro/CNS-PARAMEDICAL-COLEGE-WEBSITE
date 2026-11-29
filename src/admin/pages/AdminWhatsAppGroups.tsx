import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  MessageCircle, 
  Plus, 
  Edit, 
  Trash2, 
  RefreshCw, 
  Key, 
  Eye, 
  EyeOff, 
  Copy, 
  Check, 
  Upload, 
  X, 
  AlertTriangle, 
  QrCode, 
  Link as LinkIcon, 
  Sparkles,
  ExternalLink,
  ShieldAlert,
  Info
} from 'lucide-react';
import { 
  AdminWhatsAppGroup, 
  WhatsAppCourse, 
  WHATSAPP_COURSES,
  adminListWhatsAppGroups, 
  adminSaveWhatsAppGroup, 
  adminDeleteWhatsAppGroup, 
  generateReadablePassword, 
  processQrImageFile, 
  getStandardSessionOptions, 
  isValidSessionYear, 
  formatISTDate, 
  parseWhatsAppError 
} from '../../lib/whatsappGroups';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Skeleton } from '../../components/common/Skeleton';
import { useToast } from '../../components/ui/Toast';
import { SEO } from '../../components/common/SEO';

export const AdminWhatsAppGroups: React.FC = () => {
  const { addToast } = useToast();

  // List State
  const [groups, setGroups] = useState<AdminWhatsAppGroup[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [courseFilter, setCourseFilter] = useState<'All' | WhatsAppCourse>('All');

  // Add/Edit Modal State
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<AdminWhatsAppGroup | null>(null);
  const [course, setCourse] = useState<WhatsAppCourse>('ANM');
  const [sessionOption, setSessionOption] = useState<string>('2026-2027');
  const [customSession, setCustomSession] = useState<string>('');
  const [groupName, setGroupName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [copiedPasswordInForm, setCopiedPasswordInForm] = useState(false);
  const [inviteLink, setInviteLink] = useState('');
  const [qrImageData, setQrImageData] = useState<string | null>(null);
  const [isActive, setIsActive] = useState(true);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isProcessingQr, setIsProcessingQr] = useState(false);
  const qrFileInputRef = useRef<HTMLInputElement>(null);

  // Dedicated Password Change Modal State
  const [passwordChangeTarget, setPasswordChangeTarget] = useState<AdminWhatsAppGroup | null>(null);
  const [newPasswordValue, setNewPasswordValue] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [passwordChangeError, setPasswordChangeError] = useState<string | null>(null);
  const [copiedQuickPassword, setCopiedQuickPassword] = useState(false);

  // Delete Confirmation Modal State
  const [deleteCandidate, setDeleteCandidate] = useState<AdminWhatsAppGroup | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Success Password Notice Dialog State (Required after create or password change)
  const [savedPasswordNotice, setSavedPasswordNotice] = useState<string | null>(null);
  const [copiedNoticePassword, setCopiedNoticePassword] = useState(false);

  // View QR Code Lightbox State
  const [viewingQrGroup, setViewingQrGroup] = useState<AdminWhatsAppGroup | null>(null);

  // Active status toggle in-progress tracking
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const standardSessions = useMemo(() => getStandardSessionOptions(), []);

  // Fetch groups on mount
  const loadGroups = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await adminListWhatsAppGroups();
      setGroups(data);
    } catch (err: any) {
      const friendlyMessage = parseWhatsAppError(err);
      setLoadError(friendlyMessage);
      addToast({
        type: 'error',
        title: 'Error Loading WhatsApp Groups',
        message: friendlyMessage,
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadGroups();
  }, []);

  // Calculate current session value from selector or custom input
  const resolvedSessionYear = sessionOption === 'CUSTOM' ? customSession.trim() : sessionOption.trim();

  // Check unique rule in real time: only one group per course and session
  const duplicateGroupExists = useMemo(() => {
    if (!resolvedSessionYear) return false;
    return groups.some(
      (g) =>
        g.course === course &&
        g.session_year.toLowerCase() === resolvedSessionYear.toLowerCase() &&
        g.id !== editingGroup?.id
    );
  }, [groups, course, resolvedSessionYear, editingGroup]);

  // Open Form for Adding New Group
  const openCreateModal = () => {
    setEditingGroup(null);
    setCourse('ANM');
    // Default to the current academic session or standard session
    const defaultSession = standardSessions.includes('2026-2027') ? '2026-2027' : standardSessions[0] || '2026-2027';
    setSessionOption(defaultSession);
    setCustomSession('');
    setGroupName('');
    setPassword('');
    setShowPassword(false);
    setCopiedPasswordInForm(false);
    setInviteLink('');
    setQrImageData(null);
    setIsActive(true);
    setFormErrors({});
    setIsFormOpen(true);
  };

  // Open Form for Editing Existing Group
  const openEditModal = (item: AdminWhatsAppGroup) => {
    setEditingGroup(item);
    setCourse(item.course);

    if (standardSessions.includes(item.session_year)) {
      setSessionOption(item.session_year);
      setCustomSession('');
    } else {
      setSessionOption('CUSTOM');
      setCustomSession(item.session_year);
    }

    setGroupName(item.group_name || '');
    // Never pre-fill existing password (cannot be retrieved in plaintext)
    setPassword('');
    setShowPassword(false);
    setCopiedPasswordInForm(false);
    setInviteLink(item.invite_link || '');
    setQrImageData(item.qr_image_data || null);
    setIsActive(item.is_active);
    setFormErrors({});
    setIsFormOpen(true);
  };

  const closeFormModal = () => {
    setIsFormOpen(false);
    setEditingGroup(null);
    setFormErrors({});
    if (qrFileInputRef.current) {
      qrFileInputRef.current.value = '';
    }
  };

  // QR Code Image File Handler
  const handleQrFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessingQr(true);
    // Clear previous QR errors
    setFormErrors((prev) => {
      const copy = { ...prev };
      delete copy.qr;
      return copy;
    });

    try {
      const dataUrl = await processQrImageFile(file);
      setQrImageData(dataUrl);
      addToast({
        type: 'success',
        title: 'QR Code Processed',
        message: 'Image resized and verified under 150 KB.',
      });
    } catch (err: any) {
      const message = err?.message || 'Failed to process QR code image.';
      setFormErrors((prev) => ({ ...prev, qr: message }));
      addToast({
        type: 'error',
        title: 'QR Code Upload Error',
        message,
      });
    } finally {
      setIsProcessingQr(false);
      // Reset input value to allow re-selection
      if (qrFileInputRef.current) {
        qrFileInputRef.current.value = '';
      }
    }
  };

  // Form Validation
  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};

    // 1. Session validation
    if (!resolvedSessionYear) {
      errors.session = 'Academic session is required.';
    } else if (!isValidSessionYear(resolvedSessionYear)) {
      errors.session = "Session year must be in 'YYYY-YYYY' format (e.g. 2026-2027).";
    }

    // 2. Unique check (Course + Session)
    if (duplicateGroupExists) {
      errors.session = 'A group for this course and session already exists. Edit it instead.';
    }

    // 3. Password validation
    if (!editingGroup && !password.trim()) {
      errors.password = 'Password is required when creating a new WhatsApp group.';
    } else if (password.trim() && password.trim().length < 4) {
      errors.password = 'Password must be at least 4 characters long (6+ recommended).';
    }

    // 4. Invite link validation
    const trimmedLink = inviteLink.trim();
    if (trimmedLink && !/^https:\/\//i.test(trimmedLink)) {
      errors.inviteLink = 'WhatsApp invite link must start with https://';
    }

    // 5. At least one of link or QR is required
    if (!trimmedLink && !qrImageData) {
      errors.channels = 'At least one of a WhatsApp invite link or QR code must be provided.';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Handle Save (Create or Update)
  const handleSaveGroup = async (e: React.FormEvent) => {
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
    const enteredPassword = password.trim();

    try {
      await adminSaveWhatsAppGroup({
        id: editingGroup?.id || null,
        course,
        session_year: resolvedSessionYear,
        group_name: groupName.trim() || null,
        // On edit, passing null keeps the previous password in the database
        password: enteredPassword ? enteredPassword : null,
        invite_link: inviteLink.trim() || null,
        qr_image_data: qrImageData,
        is_active: isActive,
      });

      addToast({
        type: 'success',
        title: editingGroup ? 'WhatsApp Group Updated' : 'WhatsApp Group Created',
        message: `${course} (${resolvedSessionYear}) saved successfully.`,
      });

      closeFormModal();
      await loadGroups();

      // If a password was created or changed, show the one-time notice dialog
      if (enteredPassword) {
        setSavedPasswordNotice(enteredPassword);
      }
    } catch (err: any) {
      const friendlyMessage = parseWhatsAppError(err);
      if (friendlyMessage.includes('already exists')) {
        setFormErrors((prev) => ({ ...prev, session: friendlyMessage }));
      }
      addToast({
        type: 'error',
        title: 'Save Failed',
        message: friendlyMessage,
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Handle Quick Password Change
  const openPasswordChangeModal = (item: AdminWhatsAppGroup) => {
    setPasswordChangeTarget(item);
    setNewPasswordValue('');
    setShowNewPassword(false);
    setPasswordChangeError(null);
    setCopiedQuickPassword(false);
  };

  const closePasswordChangeModal = () => {
    setPasswordChangeTarget(null);
    setNewPasswordValue('');
    setPasswordChangeError(null);
  };

  const handleSavePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordChangeTarget) return;

    const trimmed = newPasswordValue.trim();
    if (!trimmed) {
      setPasswordChangeError('Password cannot be empty.');
      return;
    }
    if (trimmed.length < 4) {
      setPasswordChangeError('Password must be at least 4 characters long.');
      return;
    }

    setIsSavingPassword(true);
    setPasswordChangeError(null);

    try {
      await adminSaveWhatsAppGroup({
        id: passwordChangeTarget.id,
        course: passwordChangeTarget.course,
        session_year: passwordChangeTarget.session_year,
        group_name: passwordChangeTarget.group_name,
        password: trimmed,
        invite_link: passwordChangeTarget.invite_link,
        qr_image_data: passwordChangeTarget.qr_image_data,
        is_active: passwordChangeTarget.is_active,
      });

      addToast({
        type: 'success',
        title: 'Password Changed',
        message: `New password updated for ${passwordChangeTarget.course} (${passwordChangeTarget.session_year}).`,
      });

      closePasswordChangeModal();
      await loadGroups();

      // Show the required one-time dialog with the new password
      setSavedPasswordNotice(trimmed);
    } catch (err: any) {
      const friendly = parseWhatsAppError(err);
      setPasswordChangeError(friendly);
      addToast({
        type: 'error',
        title: 'Password Update Failed',
        message: friendly,
      });
    } finally {
      setIsSavingPassword(false);
    }
  };

  // Handle Status Toggle (Activate / Deactivate)
  const handleToggleActive = async (item: AdminWhatsAppGroup) => {
    setTogglingId(item.id);
    const nextStatus = !item.is_active;

    try {
      await adminSaveWhatsAppGroup({
        id: item.id,
        course: item.course,
        session_year: item.session_year,
        group_name: item.group_name,
        password: null, // Keeps the existing password
        invite_link: item.invite_link,
        qr_image_data: item.qr_image_data,
        is_active: nextStatus,
      });

      addToast({
        type: 'success',
        title: nextStatus ? 'Group Activated' : 'Group Deactivated',
        message: `${item.course} (${item.session_year}) is now ${nextStatus ? 'Active' : 'Inactive'}.`,
      });

      await loadGroups();
    } catch (err: any) {
      const friendly = parseWhatsAppError(err);
      addToast({
        type: 'error',
        title: 'Status Update Failed',
        message: friendly,
      });
    } finally {
      setTogglingId(null);
    }
  };

  // Handle Delete Confirmation
  const openDeleteDialog = (item: AdminWhatsAppGroup) => {
    setDeleteCandidate(item);
  };

  const closeDeleteDialog = () => {
    setDeleteCandidate(null);
  };

  const handleDelete = async () => {
    if (!deleteCandidate) return;
    setIsDeleting(true);

    try {
      const success = await adminDeleteWhatsAppGroup(deleteCandidate.id);
      if (success) {
        addToast({
          type: 'success',
          title: 'Group Deleted',
          message: `${deleteCandidate.course} (${deleteCandidate.session_year}) group was permanently deleted.`,
        });
        closeDeleteDialog();
        await loadGroups();
      }
    } catch (err: any) {
      const friendly = parseWhatsAppError(err);
      addToast({
        type: 'error',
        title: 'Deletion Failed',
        message: friendly,
      });
    } finally {
      setIsDeleting(false);
    }
  };

  // Filter groups
  const filteredGroups = useMemo(() => {
    if (courseFilter === 'All') return groups;
    return groups.filter((g) => g.course === courseFilter);
  }, [groups, courseFilter]);

  // Copy helper with feedback
  const handleCopyText = async (text: string, setCopiedState: (v: boolean) => void) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedState(true);
      setTimeout(() => setCopiedState(false), 2000);
      addToast({
        type: 'success',
        title: 'Copied to Clipboard',
        message: 'Password copied securely.',
      });
    } catch {
      addToast({
        type: 'error',
        title: 'Copy Failed',
        message: 'Could not copy to clipboard. Please copy manually.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <SEO
        title="WhatsApp Groups Management | Admin Console"
        description="Securely manage official WhatsApp group invite links, QR codes, and access passwords for enrolled students."
      />

      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-surface p-6 rounded-xl border border-border-subtle shadow-sm">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-brand/10 text-brand rounded-lg">
              <MessageCircle className="w-5 h-5 sm:w-6 sm:h-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-ink flex items-center gap-2">
                <span>WhatsApp Groups</span>
                <Badge variant="brand" size="sm">{groups.length} total</Badge>
              </h1>
              <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
                Manage batch invite links, QR codes, and student access passwords.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Button
            variant="secondary"
            size="sm"
            onClick={loadGroups}
            isLoading={isLoading}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh
          </Button>

          <Button
            variant="navy"
            size="sm"
            onClick={openCreateModal}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
          >
            Add WhatsApp Group
          </Button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-border-subtle pb-3 overflow-x-auto">
        <span className="text-xs font-semibold text-ink-light mr-2">Filter by Course:</span>
        <button
          type="button"
          onClick={() => setCourseFilter('All')}
          className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
            courseFilter === 'All'
              ? 'bg-brand text-white shadow-xs'
              : 'bg-surface text-ink-muted border border-border-subtle hover:text-ink hover:border-brand/40'
          }`}
        >
          All Courses ({groups.length})
        </button>
        {WHATSAPP_COURSES.map((c) => {
          const count = groups.filter((g) => g.course === c).length;
          return (
            <button
              key={c}
              type="button"
              onClick={() => setCourseFilter(c)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                courseFilter === c
                  ? 'bg-brand text-white shadow-xs'
                  : 'bg-surface text-ink-muted border border-border-subtle hover:text-ink hover:border-brand/40'
              }`}
            >
              {c} ({count})
            </button>
          );
        })}
      </div>

      {/* Content Area */}
      {isLoading ? (
        <div className="space-y-4">
          <Skeleton variant="card" className="h-20 w-full" />
          <Skeleton variant="card" className="h-20 w-full" />
          <Skeleton variant="card" className="h-20 w-full" />
        </div>
      ) : loadError ? (
        <Card variant="default" padding="lg" className="text-center py-12 border-status-error/30 bg-status-error/5">
          <AlertTriangle className="w-12 h-12 mx-auto mb-3 text-status-error" />
          <h2 className="font-bold text-base text-ink mb-1">Failed to Load WhatsApp Groups</h2>
          <p className="text-xs text-status-error mb-4 max-w-md mx-auto">{loadError}</p>
          <Button variant="primary" size="sm" onClick={loadGroups} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
            Try Again
          </Button>
        </Card>
      ) : filteredGroups.length === 0 ? (
        <Card variant="default" padding="lg" className="text-center py-12">
          <MessageCircle className="w-12 h-12 mx-auto mb-3 text-ink-light" />
          <h2 className="font-bold text-base text-ink mb-1">
            {courseFilter === 'All'
              ? 'No groups added yet. Students will be told to contact the helpdesk.'
              : `No WhatsApp groups configured for ${courseFilter}.`}
          </h2>
          <p className="text-xs text-ink-muted mb-4 max-w-md mx-auto">
            Create an entry with an invite link or QR code so verified students can join their batch channel.
          </p>
          <Button variant="navy" size="sm" onClick={openCreateModal} leftIcon={<Plus className="w-3.5 h-3.5" />}>
            Add First WhatsApp Group
          </Button>
        </Card>
      ) : (
        <Card variant="default" padding="none" className="overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border-subtle text-left text-xs sm:text-sm">
              <thead className="bg-surface-light text-ink font-semibold uppercase text-xs">
                <tr>
                  <th scope="col" className="px-4 py-3.5">Course</th>
                  <th scope="col" className="px-4 py-3.5">Session Year</th>
                  <th scope="col" className="px-4 py-3.5">Group Name</th>
                  <th scope="col" className="px-4 py-3.5 text-center">Link</th>
                  <th scope="col" className="px-4 py-3.5 text-center">QR</th>
                  <th scope="col" className="px-4 py-3.5">Status</th>
                  <th scope="col" className="px-4 py-3.5">Last Updated (IST)</th>
                  <th scope="col" className="px-4 py-3.5 text-right w-56">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle text-ink">
                {filteredGroups.map((group) => (
                  <tr key={group.id} className="hover:bg-surface-light/60 transition-colors">
                    {/* Course */}
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className="font-bold text-ink">{group.course}</span>
                    </td>

                    {/* Session Year */}
                    <td className="px-4 py-3.5 whitespace-nowrap font-mono text-ink-muted">
                      <Badge variant="neutral" size="sm">{group.session_year}</Badge>
                    </td>

                    {/* Group Name */}
                    <td className="px-4 py-3.5">
                      <span className="text-ink font-medium">
                        {group.group_name || <span className="text-ink-light italic">Not specified</span>}
                      </span>
                    </td>

                    {/* Link Column */}
                    <td className="px-4 py-3.5 whitespace-nowrap text-center">
                      {group.invite_link ? (
                        <Badge variant="success" size="sm" className="inline-flex items-center gap-1">
                          <Check className="w-3 h-3" />
                          <span>Set</span>
                        </Badge>
                      ) : (
                        <span className="text-xs text-ink-light">Not set</span>
                      )}
                    </td>

                    {/* QR Column */}
                    <td className="px-4 py-3.5 whitespace-nowrap text-center">
                      {group.qr_image_data ? (
                        <button
                          type="button"
                          onClick={() => setViewingQrGroup(group)}
                          className="inline-flex items-center gap-1.5 p-1 rounded border border-border-subtle hover:border-brand transition-colors bg-white shadow-2xs group focus-ring"
                          title="Click to view larger QR Code"
                        >
                          <img
                            src={group.qr_image_data}
                            alt={`${group.course} QR thumbnail`}
                            className="w-7 h-7 object-contain rounded"
                          />
                          <span className="text-2xs text-brand underline group-hover:text-brand-dark">View</span>
                        </button>
                      ) : (
                        <span className="text-xs text-ink-light">Not set</span>
                      )}
                    </td>

                    {/* Status Column */}
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(group)}
                        disabled={togglingId === group.id}
                        className="inline-flex items-center gap-1.5 focus:outline-none focus-ring rounded"
                        title={`Click to ${group.is_active ? 'deactivate' : 'activate'}`}
                      >
                        <Badge
                          variant={group.is_active ? 'success' : 'neutral'}
                          size="sm"
                          className="cursor-pointer hover:opacity-80 transition-opacity"
                        >
                          {group.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </button>
                    </td>

                    {/* Last Updated (IST) */}
                    <td className="px-4 py-3.5 whitespace-nowrap text-ink-muted text-xs">
                      {formatISTDate(group.updated_at || group.created_at)}
                    </td>

                    {/* Row Actions */}
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditModal(group)}
                          className="text-brand hover:text-brand-dark"
                          leftIcon={<Edit className="w-3.5 h-3.5" />}
                          title="Edit Group Details"
                        >
                          Edit
                        </Button>

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openPasswordChangeModal(group)}
                          className="text-navy hover:text-brand"
                          leftIcon={<Key className="w-3.5 h-3.5" />}
                          title="Change Access Password"
                        >
                          Password
                        </Button>

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openDeleteDialog(group)}
                          className="text-status-error hover:text-red-800 hover:bg-status-error/10"
                          leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                          title="Delete WhatsApp Group"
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

      {/* ========================================================= */}
      {/* ADD / EDIT MODAL                                          */}
      {/* ========================================================= */}
      <Modal
        isOpen={isFormOpen}
        onClose={closeFormModal}
        title={editingGroup ? `Edit WhatsApp Group: ${editingGroup.course}` : 'Add WhatsApp Group'}
        description={
          editingGroup
            ? `Update links, QR code, or change access password for ${editingGroup.course} (${editingGroup.session_year}).`
            : 'Configure WhatsApp invite link, QR code, and student access password for a course batch.'
        }
        size="lg"
      >
        <form onSubmit={handleSaveGroup} className="space-y-5">
          {/* Unique Rule Notice */}
          <div className="p-3 rounded-lg bg-surface-muted border border-border-subtle flex items-start gap-2.5 text-xs text-ink-muted">
            <Info className="w-4 h-4 text-brand shrink-0 mt-0.5" />
            <span>
              <strong>Unique Group Rule:</strong> Only one group is permitted per Course and Session Year. If a group already exists for this batch, edit that group instead.
            </span>
          </div>

          {/* Duplicate Warning Callout */}
          {duplicateGroupExists && (
            <div className="p-3.5 rounded-lg bg-status-error/10 border border-status-error/40 flex items-start gap-2.5 text-xs text-status-error">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Duplicate Group Detected</p>
                <p>A group for this course and session already exists. Edit it instead.</p>
              </div>
            </div>
          )}

          {/* Row 1: Course & Session Year */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Select
              id="group-course"
              label="Course"
              value={course}
              onChange={(e) => setCourse(e.target.value as WhatsAppCourse)}
              options={WHATSAPP_COURSES.map((c) => ({ label: c, value: c }))}
              required
            />

            <div className="space-y-2">
              <Select
                id="group-session-select"
                label="Session Year"
                value={sessionOption}
                onChange={(e) => setSessionOption(e.target.value)}
                options={[
                  ...standardSessions.map((s) => ({ label: s, value: s })),
                  { label: 'Custom Session (Type manually)...', value: 'CUSTOM' },
                ]}
                error={formErrors.session}
                helperText={sessionOption !== 'CUSTOM' ? `Selected academic session: ${sessionOption}` : undefined}
                required
              />

              {sessionOption === 'CUSTOM' && (
                <Input
                  id="group-custom-session"
                  label="Enter Custom Session Year *"
                  placeholder="e.g. 2024-2025"
                  value={customSession}
                  onChange={(e) => setCustomSession(e.target.value)}
                  error={formErrors.session}
                  helperText="Format: 'YYYY-YYYY' (e.g. 2026-2027)"
                  required
                />
              )}
            </div>
          </div>

          {/* Row 2: Group Name */}
          <Input
            id="group-name"
            label="Group Name (Optional)"
            placeholder="e.g. CNS ANM Batch 2026-27 Official"
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            helperText="Internal or display name shown to students on verification."
          />

          {/* Row 3: Password Field & Controls */}
          <div className="p-4 rounded-xl border border-border-subtle bg-surface-light space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <label htmlFor="group-password" className="block text-sm font-semibold text-ink">
                  {editingGroup ? 'Change Password (Optional)' : 'Access Password *'}
                </label>
                <p className="text-xs text-ink-muted mt-0.5">
                  {editingGroup
                    ? 'Leave blank to keep the current password'
                    : 'Required: Students must enter this password to reveal the link or QR.'}
                </p>
              </div>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  const randomPass = generateReadablePassword(8);
                  setPassword(randomPass);
                  setShowPassword(true);
                  setCopiedPasswordInForm(false);
                }}
                leftIcon={<Sparkles className="w-3.5 h-3.5 text-accent" />}
                className="text-xs"
              >
                Generate random password
              </Button>
            </div>

            <div className="relative">
              <Input
                id="group-password"
                type={showPassword ? 'text' : 'password'}
                label=""
                placeholder={editingGroup ? 'Leave blank to keep the current password' : 'Enter 8-character password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setCopiedPasswordInForm(false);
                }}
                error={formErrors.password}
                helperText="Minimum 4 characters (6+ recommended for enhanced security). Never stored in plaintext."
                leftIcon={<Key className="w-4 h-4 text-ink-light" />}
              />

              <div className="absolute right-2 top-2 flex items-center gap-1">
                {password && (
                  <button
                    type="button"
                    onClick={() => handleCopyText(password, setCopiedPasswordInForm)}
                    className="p-1.5 text-ink-light hover:text-ink rounded hover:bg-surface transition-colors"
                    title="Copy password to clipboard"
                    aria-label="Copy password"
                  >
                    {copiedPasswordInForm ? (
                      <Check className="w-4 h-4 text-status-success" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="p-1.5 text-ink-light hover:text-ink rounded hover:bg-surface transition-colors"
                  title={showPassword ? 'Hide password' : 'Show password'}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          {/* Row 4: WhatsApp Invite Link */}
          <div className="space-y-1">
            <Input
              id="group-invite-link"
              type="url"
              label="WhatsApp Invite Link (Optional if QR is uploaded)"
              placeholder="https://chat.whatsapp.com/..."
              value={inviteLink}
              onChange={(e) => setInviteLink(e.target.value)}
              error={formErrors.inviteLink}
              helperText="Must start with https:// (e.g. https://chat.whatsapp.com/L123abc)"
              leftIcon={<LinkIcon className="w-4 h-4 text-ink-light" />}
            />
          </div>

          {/* Row 5: QR Image Upload & Preview */}
          <div className="space-y-2 p-4 rounded-xl border border-border-subtle bg-surface-light">
            <div className="flex items-center justify-between">
              <div>
                <span className="block text-sm font-semibold text-ink">
                  QR Code Image (Optional if invite link is given)
                </span>
                <p className="text-xs text-ink-muted mt-0.5">
                  Upload a PNG, JPG, or WebP. Automatically downscaled to max 600px and limited to 150 KB.
                </p>
              </div>
              {qrImageData && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setQrImageData(null)}
                  className="text-status-error text-xs hover:bg-status-error/10"
                  leftIcon={<X className="w-3.5 h-3.5" />}
                >
                  Remove QR Code
                </Button>
              )}
            </div>

            {formErrors.qr && (
              <p className="text-xs text-status-error font-medium flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                {formErrors.qr}
              </p>
            )}

            {/* QR Preview & Upload Trigger */}
            <div className="flex flex-col sm:flex-row items-center gap-4 pt-1">
              {qrImageData ? (
                <div className="relative group p-2 bg-white rounded-lg border border-border-subtle shadow-xs shrink-0">
                  <img
                    src={qrImageData}
                    alt="Uploaded QR Code Preview"
                    className="w-24 h-24 object-contain rounded"
                  />
                  <div className="text-[10px] text-center text-ink-muted mt-1">QR Ready (PNG)</div>
                </div>
              ) : (
                <div className="w-24 h-24 rounded-lg border-2 border-dashed border-border-subtle flex flex-col items-center justify-center text-ink-light shrink-0 bg-surface">
                  <QrCode className="w-8 h-8 opacity-50" />
                  <span className="text-[10px] mt-1">No QR Code</span>
                </div>
              )}

              <div className="space-y-2 w-full text-center sm:text-left">
                <input
                  ref={qrFileInputRef}
                  type="file"
                  id="group-qr-file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleQrFileSelected}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  isLoading={isProcessingQr}
                  disabled={isProcessingQr}
                  onClick={() => qrFileInputRef.current?.click()}
                  leftIcon={<Upload className="w-3.5 h-3.5" />}
                >
                  {qrImageData ? 'Replace QR Image' : 'Upload QR Image'}
                </Button>
                <p className="text-2xs text-ink-light">
                  Max file size: 150 KB. Formats: PNG, JPG, WebP.
                </p>
              </div>
            </div>
          </div>

          {/* Validation for at least one channel */}
          {formErrors.channels && (
            <div className="p-3 rounded-lg bg-status-error/10 border border-status-error/30 text-xs text-status-error font-medium flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{formErrors.channels}</span>
            </div>
          )}

          {/* Row 6: Active Toggle */}
          <div className="pt-2 border-t border-border-subtle">
            <label className="flex items-center gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                id="group-is-active"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded border-border-subtle text-brand focus:ring-brand h-4 w-4 cursor-pointer"
              />
              <span className="text-xs sm:text-sm font-semibold text-ink">
                Active (Accessible to students using password)
              </span>
              <Badge variant={isActive ? 'success' : 'neutral'} size="sm">
                {isActive ? 'Active' : 'Inactive'}
              </Badge>
            </label>
          </div>

          {/* Modal Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-border-subtle">
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={closeFormModal}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              isLoading={isSaving}
              disabled={isSaving || duplicateGroupExists}
              leftIcon={<Plus className="w-4 h-4" />}
            >
              {editingGroup ? 'Save Changes' : 'Create Group'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ========================================================= */}
      {/* QUICK CHANGE PASSWORD MODAL                               */}
      {/* ========================================================= */}
      <Modal
        isOpen={Boolean(passwordChangeTarget)}
        onClose={closePasswordChangeModal}
        title="Change WhatsApp Group Password"
        description={
          passwordChangeTarget
            ? `Set a new student access password for ${passwordChangeTarget.course} (${passwordChangeTarget.session_year}).`
            : undefined
        }
        size="sm"
      >
        {passwordChangeTarget && (
          <form onSubmit={handleSavePasswordChange} className="space-y-4">
            <div className="p-3 rounded-lg bg-surface-muted border border-border-subtle text-xs text-ink-muted">
              Updating password for: <strong>{passwordChangeTarget.course} ({passwordChangeTarget.session_year})</strong>.
              The old password will immediately stop working.
            </div>

            {passwordChangeError && (
              <div className="p-3 rounded-lg bg-status-error/10 border border-status-error/30 text-xs text-status-error flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{passwordChangeError}</span>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="quick-new-password" className="text-xs font-semibold text-ink">
                  New Password *
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const pass = generateReadablePassword(8);
                    setNewPasswordValue(pass);
                    setShowNewPassword(true);
                    setCopiedQuickPassword(false);
                  }}
                  className="text-2xs font-semibold text-brand hover:underline inline-flex items-center gap-1"
                >
                  <Sparkles className="w-3 h-3 text-accent" />
                  <span>Generate Random</span>
                </button>
              </div>

              <div className="relative">
                <Input
                  id="quick-new-password"
                  type={showNewPassword ? 'text' : 'password'}
                  label=""
                  placeholder="Enter at least 4 characters"
                  value={newPasswordValue}
                  onChange={(e) => {
                    setNewPasswordValue(e.target.value);
                    setCopiedQuickPassword(false);
                  }}
                  helperText="Minimum 4 characters (6+ recommended). Never stored in plaintext."
                  leftIcon={<Key className="w-4 h-4 text-ink-light" />}
                  required
                />

                <div className="absolute right-2 top-2 flex items-center gap-1">
                  {newPasswordValue && (
                    <button
                      type="button"
                      onClick={() => handleCopyText(newPasswordValue, setCopiedQuickPassword)}
                      className="p-1.5 text-ink-light hover:text-ink rounded hover:bg-surface transition-colors"
                      title="Copy password to clipboard"
                      aria-label="Copy password"
                    >
                      {copiedQuickPassword ? (
                        <Check className="w-4 h-4 text-status-success" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="p-1.5 text-ink-light hover:text-ink rounded hover:bg-surface transition-colors"
                    title={showNewPassword ? 'Hide password' : 'Show password'}
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-border-subtle">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={closePasswordChangeModal}
                disabled={isSavingPassword}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={isSavingPassword}
                disabled={isSavingPassword || !newPasswordValue.trim()}
                leftIcon={<Key className="w-3.5 h-3.5" />}
              >
                Update Password
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* ========================================================= */}
      {/* ONE-TIME PASSWORD SAVED DIALOG                            */}
      {/* Prompt rule: "After a successful create or password       */}
      {/* change, show a dialog 'Password saved: <password>.        */}
      {/* Share it with students through the helpdesk. It cannot     */}
      {/* be shown again after you close this.' with a Copy button." */}
      {/* ========================================================= */}
      <Modal
        isOpen={Boolean(savedPasswordNotice)}
        onClose={() => setSavedPasswordNotice(null)}
        title="WhatsApp Password Saved"
        size="md"
      >
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-accent-light/40 border border-accent/40 flex items-start gap-3">
            <ShieldAlert className="w-6 h-6 text-brand shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm text-ink space-y-2">
              <p className="font-bold text-navy">Important: Save or Share Password Now</p>
              <p>
                Password saved:{' '}
                <strong className="font-mono text-base bg-white px-2.5 py-1 rounded border border-border-subtle text-brand select-all inline-block shadow-2xs">
                  {savedPasswordNotice}
                </strong>
              </p>
              <p className="text-ink-muted">
                Share it with students through the helpdesk. It cannot be shown again after you close this.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => handleCopyText(savedPasswordNotice || '', setCopiedNoticePassword)}
              leftIcon={copiedNoticePassword ? <Check className="w-4 h-4 text-status-success" /> : <Copy className="w-4 h-4" />}
            >
              {copiedNoticePassword ? 'Copied to Clipboard!' : 'Copy Password'}
            </Button>

            <Button
              type="button"
              variant="navy"
              size="md"
              onClick={() => setSavedPasswordNotice(null)}
            >
              I Have Saved This Password
            </Button>
          </div>
        </div>
      </Modal>

      {/* ========================================================= */}
      {/* DELETE CONFIRMATION MODAL                                 */}
      {/* ========================================================= */}
      <Modal
        isOpen={Boolean(deleteCandidate)}
        onClose={closeDeleteDialog}
        title="Delete WhatsApp Group"
        size="sm"
      >
        {deleteCandidate && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-lg bg-status-error/10 border border-status-error/30 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-status-error shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <p className="font-bold text-status-error">Permanent Deletion Warning</p>
                <p className="text-ink">
                  Are you sure you want to delete the group for{' '}
                  <span className="font-bold">
                    {deleteCandidate.course} ({deleteCandidate.session_year})
                  </span>?
                </p>
                <p className="text-status-error font-medium">
                  Students will no longer be able to join with this password.
                </p>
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
                Delete Group
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* ========================================================= */}
      {/* VIEW QR CODE LIGHTBOX MODAL                               */}
      {/* ========================================================= */}
      <Modal
        isOpen={Boolean(viewingQrGroup)}
        onClose={() => setViewingQrGroup(null)}
        title={`${viewingQrGroup?.course} (${viewingQrGroup?.session_year}) QR Code`}
        size="sm"
      >
        {viewingQrGroup?.qr_image_data && (
          <div className="space-y-4 text-center">
            <div className="p-4 bg-white rounded-xl border border-border-subtle shadow-sm inline-block mx-auto">
              <img
                src={viewingQrGroup.qr_image_data}
                alt={`${viewingQrGroup.course} QR Code`}
                className="w-64 h-64 object-contain mx-auto"
              />
            </div>
            {viewingQrGroup.invite_link && (
              <div className="pt-2 text-xs">
                <a
                  href={viewingQrGroup.invite_link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-brand hover:underline inline-flex items-center gap-1 font-semibold"
                >
                  <span>Open WhatsApp Invite Link</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
            <div className="pt-3 border-t border-border-subtle flex justify-end">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setViewingQrGroup(null)}
              >
                Close Preview
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default AdminWhatsAppGroups;
