import React, { useState, useEffect, useRef, useMemo } from 'react';
import QRCode from 'qrcode';
import { 
  MessageCircle, 
  ExternalLink, 
  Copy, 
  Check, 
  Key, 
  Eye, 
  EyeOff, 
  AlertTriangle, 
  Phone, 
  RefreshCw,
  QrCode as QrIcon
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { siteConfig } from '../../content/siteConfig';
import { 
  WhatsAppCourse, 
  WHATSAPP_COURSES, 
  WhatsAppGroupOption, 
  PublicWhatsAppGroupResult, 
  listWhatsAppGroupOptions, 
  getWhatsAppGroup 
} from '../../lib/whatsappGroups';

export interface JoinWhatsAppModalProps {
  isOpen: boolean;
  onClose: () => void;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
}

export const JoinWhatsAppModal: React.FC<JoinWhatsAppModalProps> = ({
  isOpen,
  onClose,
  returnFocusRef,
}) => {
  // Step State: 1 = Verification Form, 2 = Group Access Revealed
  const [currentStep, setCurrentStep] = useState<1 | 2>(1);

  // Options State (Course & Sessions)
  const [availableOptions, setAvailableOptions] = useState<WhatsAppGroupOption[]>([]);
  const [isLoadingOptions, setIsLoadingOptions] = useState(false);
  const [optionsError, setOptionsError] = useState<string | null>(null);

  // Form Input State
  const [selectedCourse, setSelectedCourse] = useState<WhatsAppCourse>('ANM');
  const [selectedSession, setSelectedSession] = useState<string>('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationError, setVerificationError] = useState<string | null>(null);

  // Verified Group Access State (Strictly cleared on close)
  const [verifiedGroup, setVerifiedGroup] = useState<PublicWhatsAppGroupResult | null>(null);
  const [generatedQr, setGeneratedQr] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Refs for accessibility focus
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const joinButtonRef = useRef<HTMLAnchorElement>(null);
  const closeStep2ButtonRef = useRef<HTMLButtonElement>(null);

  // Filter and sort available sessions for the currently selected course (newest first)
  const courseSessions = useMemo(() => {
    const sessions = availableOptions
      .filter((opt) => opt.course === selectedCourse)
      .map((opt) => opt.session_year);

    // Deduplicate
    const uniqueSessions = Array.from(new Set(sessions));

    // Sort newest first: 'YYYY-YYYY' sorted by start year descending
    return uniqueSessions.sort((a, b) => {
      const startA = parseInt(a.split('-')[0], 10) || 0;
      const startB = parseInt(b.split('-')[0], 10) || 0;
      return startB - startA;
    });
  }, [availableOptions, selectedCourse]);

  // Keep selectedSession synced with courseSessions (preselect newest)
  useEffect(() => {
    if (courseSessions.length > 0) {
      if (!courseSessions.includes(selectedSession)) {
        setSelectedSession(courseSessions[0]);
      }
    } else {
      setSelectedSession('');
    }
  }, [courseSessions, selectedSession]);

  // Load options when modal opens; purge sensitive data on close
  useEffect(() => {
    if (isOpen) {
      setCurrentStep(1);
      setPassword('');
      setShowPassword(false);
      setVerificationError(null);
      setVerifiedGroup(null);
      setGeneratedQr(null);
      setCopiedLink(false);

      let isMounted = true;
      const fetchOptions = async () => {
        setIsLoadingOptions(true);
        setOptionsError(null);
        try {
          const data = await listWhatsAppGroupOptions();
          if (isMounted) {
            setAvailableOptions(data);
            // If current course has no options, default to first course that does
            const hasCurrent = data.some((opt) => opt.course === selectedCourse);
            if (!hasCurrent) {
              const firstWithSessions = WHATSAPP_COURSES.find((c) =>
                data.some((opt) => opt.course === c)
              );
              if (firstWithSessions) {
                setSelectedCourse(firstWithSessions);
              }
            }
          }
        } catch {
          if (isMounted) {
            setOptionsError('Failed to load active WhatsApp groups. Please check your connection or contact the helpdesk.');
          }
        } finally {
          if (isMounted) {
            setIsLoadingOptions(false);
          }
        }
      };

      fetchOptions();
    } else {
      // PRIVACY RULE: Purge password, links, and QR codes completely on close
      setPassword('');
      setShowPassword(false);
      setVerificationError(null);
      setVerifiedGroup(null);
      setGeneratedQr(null);
      setCopiedLink(false);
      setCurrentStep(1);
    }
  }, [isOpen]);

  // Manage focus when moving to Step 2
  useEffect(() => {
    if (isOpen && currentStep === 2) {
      setTimeout(() => {
        if (joinButtonRef.current) {
          joinButtonRef.current.focus();
        } else if (closeStep2ButtonRef.current) {
          closeStep2ButtonRef.current.focus();
        }
      }, 50);
    }
  }, [isOpen, currentStep]);

  // Safe Close Handler: Purges state and restores focus to triggering menu item
  const handleClose = () => {
    setPassword('');
    setShowPassword(false);
    setVerificationError(null);
    setVerifiedGroup(null);
    setGeneratedQr(null);
    setCopiedLink(false);
    setCurrentStep(1);
    onClose();

    // Return focus to menu item
    setTimeout(() => {
      if (returnFocusRef?.current && document.body.contains(returnFocusRef.current)) {
        returnFocusRef.current.focus();
      }
    }, 50);
  };

  // Step 1: Verification Form Submission
  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isVerifying) return;

    const trimmedPassword = password.trim();
    if (!trimmedPassword) {
      setVerificationError('Please enter your batch password.');
      passwordInputRef.current?.focus();
      return;
    }

    if (!selectedSession) {
      setVerificationError('No academic session selected.');
      return;
    }

    setIsVerifying(true);
    setVerificationError(null);

    try {
      const result = await getWhatsAppGroup(selectedCourse, selectedSession, trimmedPassword);

      if (!result) {
        // Empty result = wrong password (or no such group)
        setVerificationError('Incorrect password for this course and session. Please check with the helpdesk.');
        return;
      }

      // Valid group retrieved
      setVerifiedGroup(result);

      // If no pre-uploaded QR code is available but an invite link exists, generate one dynamically
      if (!result.qr_image_data && result.invite_link) {
        try {
          const qrDataUrl = await QRCode.toDataURL(result.invite_link, {
            width: 320,
            margin: 2,
            color: {
              dark: '#0f172a',
              light: '#ffffff',
            },
          });
          setGeneratedQr(qrDataUrl);
        } catch {
          setGeneratedQr(null);
        }
      }

      // Advance to Step 2
      setCurrentStep(2);
    } catch (err: any) {
      const msg = err?.message || String(err || '');
      if (msg.includes('TOO_MANY_ATTEMPTS')) {
        setVerificationError('Too many wrong attempts. Please wait 10 minutes or contact the helpdesk.');
      } else {
        setVerificationError('An unexpected error occurred while verifying credentials. Please contact the helpdesk.');
      }
    } finally {
      setIsVerifying(false);
    }
  };

  // Copy WhatsApp Invite Link
  const handleCopyLink = async () => {
    if (!verifiedGroup?.invite_link) return;
    try {
      await navigator.clipboard.writeText(verifiedGroup.invite_link);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Fallback
    }
  };

  // QR display source priority: uploaded QR -> dynamically generated QR
  const qrDisplaySource = verifiedGroup?.qr_image_data || generatedQr;

  // Step 2 Dialog Title
  const step2Title = verifiedGroup?.group_name && verifiedGroup.group_name.trim()
    ? verifiedGroup.group_name
    : `${selectedCourse} (${selectedSession}) Group`;

  return (
    <>
      {/* ========================================================= */}
      {/* STEP 1 MODAL: Verification Form                           */}
      {/* ========================================================= */}
      <Modal
        isOpen={isOpen && currentStep === 1}
        onClose={handleClose}
        title="Join your batch's WhatsApp group"
        description="Verify your course batch credentials to reveal your official class WhatsApp group invite link and QR code."
        size="md"
      >
        <div className="space-y-4">
          {/* Loading Options State */}
          {isLoadingOptions ? (
            <div className="py-8 text-center space-y-3">
              <div className="w-8 h-8 border-3 border-brand border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs text-ink-muted">Loading available batches...</p>
            </div>
          ) : optionsError ? (
            /* Error Loading Options */
            <div className="p-4 rounded-xl bg-status-error/10 border border-status-error/30 text-xs text-ink space-y-3">
              <div className="flex items-start gap-2.5 text-status-error">
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Unable to Load Batches</p>
                  <p>{optionsError}</p>
                </div>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-status-error/20">
                <a
                  href={siteConfig.helpdeskPhone.link}
                  className="inline-flex items-center gap-1.5 font-bold text-brand hover:underline"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Call Helpdesk ({siteConfig.helpdeskPhone.display})</span>
                </a>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setIsLoadingOptions(true);
                    setOptionsError(null);
                    listWhatsAppGroupOptions()
                      .then((data) => setAvailableOptions(data))
                      .catch(() => setOptionsError('Could not connect. Please call helpdesk.'))
                      .finally(() => setIsLoadingOptions(false));
                  }}
                  leftIcon={<RefreshCw className="w-3 h-3" />}
                >
                  Retry
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleVerify} className="space-y-4" noValidate>
              {/* Inline Verification Error Banner */}
              {verificationError && (
                <div
                  id="whatsapp-verify-error"
                  role="alert"
                  className="p-3.5 rounded-lg bg-status-error/10 border border-status-error/40 text-xs text-status-error flex items-start gap-2.5 font-medium animate-fadeIn"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="flex-1">
                    <p>{verificationError}</p>
                    <a
                      href={siteConfig.helpdeskPhone.link}
                      className="inline-flex items-center gap-1 font-bold underline mt-1 text-status-error hover:opacity-80"
                    >
                      <Phone className="w-3 h-3" />
                      <span>Contact Helpdesk: {siteConfig.helpdeskPhone.display}</span>
                    </a>
                  </div>
                </div>
              )}

              {/* Course Selector */}
              <Select
                id="student-course-select"
                label="Course *"
                value={selectedCourse}
                onChange={(e) => {
                  setSelectedCourse(e.target.value as WhatsAppCourse);
                  setVerificationError(null);
                }}
                options={WHATSAPP_COURSES.map((c) => ({ label: c, value: c }))}
                required
              />

              {/* Session Selector (Filtered to chosen course) */}
              {courseSessions.length > 0 ? (
                <Select
                  id="student-session-select"
                  label="Session Year *"
                  value={selectedSession}
                  onChange={(e) => {
                    setSelectedSession(e.target.value);
                    setVerificationError(null);
                  }}
                  options={courseSessions.map((s) => ({ label: s, value: s }))}
                  helperText="Select your enrollment academic session (newest preselected)."
                  required
                />
              ) : (
                /* Notice if chosen course has NO active sessions */
                <div className="p-4 rounded-xl bg-accent-light/50 border border-accent/40 text-xs text-ink space-y-2">
                  <p className="font-bold text-navy flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-accent shrink-0" />
                    <span>No Active Group Available</span>
                  </p>
                  <p className="text-ink-muted">
                    No group is available for this course yet. Please contact the helpdesk:{' '}
                    <a
                      href={siteConfig.helpdeskPhone.link}
                      className="font-bold text-brand hover:underline inline-flex items-center gap-1"
                    >
                      <Phone className="w-3 h-3" />
                      <span>{siteConfig.helpdeskPhone.display}</span>
                    </a>
                  </p>
                </div>
              )}

              {/* Password Field: Hidden if course has no sessions */}
              {courseSessions.length > 0 && (
                <div className="space-y-1.5">
                  <div className="relative">
                    <Input
                      ref={passwordInputRef}
                      id="student-group-password"
                      type={showPassword ? 'text' : 'password'}
                      label="Batch Access Password *"
                      placeholder="Enter the password provided by administration"
                      autoComplete="off"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setVerificationError(null);
                      }}
                      aria-describedby={verificationError ? 'whatsapp-verify-error' : undefined}
                      leftIcon={<Key className="w-4 h-4 text-ink-light" />}
                      required
                    />

                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2 top-8 p-2 text-ink-light hover:text-ink rounded focus-ring transition-colors"
                      title={showPassword ? 'Hide password' : 'Show password'}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {/* Submit Button */}
              {courseSessions.length > 0 && (
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  className="w-full mt-2"
                  isLoading={isVerifying}
                  disabled={isVerifying || !password.trim()}
                  leftIcon={<MessageCircle className="w-4 h-4" />}
                >
                  {isVerifying ? 'Verifying Password...' : 'Verify & Reveal WhatsApp Group'}
                </Button>
              )}

              {/* Permanent Helpdesk Reference Line */}
              <div className="pt-3 border-t border-border-subtle text-center text-xs text-ink-muted">
                Don't have the password?{' '}
                <a
                  href={siteConfig.helpdeskPhone.link}
                  className="font-semibold text-brand hover:underline inline-flex items-center gap-1"
                >
                  <Phone className="w-3 h-3" />
                  <span>Contact the helpdesk: {siteConfig.helpdeskPhone.display}</span>
                </a>
              </div>
            </form>
          )}
        </div>
      </Modal>

      {/* ========================================================= */}
      {/* STEP 2 MODAL: WhatsApp Group Joined Dialog                 */}
      {/* ========================================================= */}
      <Modal
        isOpen={isOpen && currentStep === 2}
        onClose={handleClose}
        title={step2Title}
        description={`Official ${selectedCourse} batch communication channel (${selectedSession}).`}
        size="md"
      >
        <div className="space-y-5 text-center">
          {/* Action Buttons: Join & Copy */}
          {verifiedGroup?.invite_link && (
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <a
                ref={joinButtonRef}
                href={verifiedGroup.invite_link}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg font-bold text-white bg-[#25D366] hover:bg-[#1EBE5D] transition-colors shadow-sm text-sm sm:text-base focus-ring"
              >
                <MessageCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>Join on WhatsApp</span>
                <ExternalLink className="w-4 h-4 ml-1 opacity-80 shrink-0" aria-hidden="true" />
              </a>

              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={handleCopyLink}
                className="w-full sm:w-auto"
                leftIcon={copiedLink ? <Check className="w-4 h-4 text-status-success" /> : <Copy className="w-4 h-4" />}
              >
                {copiedLink ? 'Copied Link!' : 'Copy Link'}
              </Button>
            </div>
          )}

          {/* QR Code Card */}
          {qrDisplaySource ? (
            <div className="space-y-3">
              <div className="p-3 sm:p-4 bg-white rounded-2xl border border-border-subtle shadow-sm inline-block mx-auto max-w-full">
                <img
                  src={qrDisplaySource}
                  alt="WhatsApp group QR code"
                  className="w-52 h-52 sm:w-60 sm:h-60 object-contain mx-auto rounded"
                />
              </div>

              {/* Note below QR */}
              <p className="text-xs text-ink-muted max-w-sm mx-auto leading-relaxed">
                Scan this QR with another phone, or tap the button. Please do not share this link outside your batch.
              </p>
            </div>
          ) : (
            <div className="p-6 bg-surface-muted rounded-xl border border-border-subtle text-xs text-ink-muted flex flex-col items-center gap-2">
              <QrIcon className="w-8 h-8 opacity-40 text-ink-light" />
              <p>No QR code image uploaded for this group. Use the join button above.</p>
            </div>
          )}

          {/* Dialog Close Footer */}
          <div className="pt-4 border-t border-border-subtle flex items-center justify-center">
            <Button
              ref={closeStep2ButtonRef}
              type="button"
              variant="ghost"
              size="md"
              onClick={handleClose}
              className="text-ink-muted hover:text-ink text-xs sm:text-sm"
            >
              Close Window
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
};

export default JoinWhatsAppModal;
