import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  Upload,
  CheckCircle2,
  AlertCircle,
  X,
  ArrowRight,
  ShieldCheck,
  FileCheck,
  Copy,
  Printer,
  Sparkles,
  Lock,
  Clock,
  Home
} from 'lucide-react';
import { siteConfig } from '../content/siteConfig';
import { supabase } from '../lib/supabase';
import { useAdminAuth } from '../admin/AdminAuthContext';
import { 
  formatIstDate, 
  fetchAdmissionSettings, 
  subscribeAdmissionSettingsChange 
} from '../lib/dataStore';
import { Section } from '../components/ui/Section';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { useToast } from '../components/ui/Toast';
import { SEO } from '../components/common/SEO';

// Indian States and Union Territories
const INDIAN_STATES = [
  'Andaman and Nicobar Islands',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Lakshadweep',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
];

// Passing Years from 1990 to current year
const CURRENT_YEAR = new Date().getFullYear();
const PASSING_YEARS = Array.from(
  { length: CURRENT_YEAR - 1990 + 1 },
  (_, i) => String(CURRENT_YEAR - i)
);

// Intermediate Subjects
const INTERMEDIATE_SUBJECTS = [
  'Physics',
  'Chemistry',
  'Biology',
  'Mathematics',
  'Biotechnology',
  'Economics',
  'Political Science',
  'History',
  'Geography',
  'Civics',
  'Business Studies',
  'Accountancy',
  'Home Science',
  'Sociology',
  'Psychology',
  'Philosophy',
  'Health Care Science - Vocational Stream',
  'Science',
  'Literature',
  'Education',
  'Hindi',
];

const INTERMEDIATE_STREAMS = [
  'ARTS',
  'SCIENCE (PCB)',
  'SCIENCE (PCM)',
  'SCIENCE (OTHER)',
  'COMMERCE',
  'VOCATIONAL',
  'OTHER',
];

const INTERMEDIATE_BOARDS = [
  'U.P. Board',
  'CBSE',
  'ICSE/ISC',
  'NIOS',
  'Other',
];

const MAX_FILE_SIZE = 204800; // 200 KB in bytes

interface FileState {
  file: File;
  previewUrl?: string;
  name: string;
  size: number;
}

interface FormState {
  course: 'ANM' | 'GNM' | 'B.Sc. Nursing' | '';
  first_name: string;
  surname: string;
  father_name: string;
  mother_name: string;
  dob: string;
  gender: 'Male' | 'Female' | 'Other' | '';
  caste: 'GENERAL' | 'SC' | 'ST' | 'OBC' | 'NONE' | '';
  freedom_fighter_dependant: boolean;
  handicapped: boolean;
  intermediate_stream: string;
  intermediate_board: string;
  intermediate_subjects: string[];
  english_option: 'English Core' | 'English Elective' | 'Without English' | '';
  intermediate_percentage: string;
  mobile: string;
  email: string;
  aadhaar_no: string;
  address: string;
  pincode: string;
  state: string;
  district: string;
  highschool_roll_no: string;
  highschool_year: string;
  intermediate_roll_no: string;
  intermediate_year: string;
  consent: boolean;
}

const initialFormState: FormState = {
  course: '',
  first_name: '',
  surname: '',
  father_name: '',
  mother_name: '',
  dob: '',
  gender: '',
  caste: '',
  freedom_fighter_dependant: false,
  handicapped: false,
  intermediate_stream: '',
  intermediate_board: '',
  intermediate_subjects: [],
  english_option: '',
  intermediate_percentage: '',
  mobile: '',
  email: '',
  aadhaar_no: '',
  address: '',
  pincode: '',
  state: 'Uttar Pradesh',
  district: '',
  highschool_roll_no: '',
  highschool_year: '',
  intermediate_roll_no: '',
  intermediate_year: '',
  consent: false,
};

// Check if a file starts with PDF magic bytes (%PDF-)
const checkPdfMagicBytes = async (file: File): Promise<boolean> => {
  try {
    const slice = file.slice(0, 5);
    const buffer = await slice.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const header = String.fromCharCode(...bytes);
    return header === '%PDF-';
  } catch {
    return false;
  }
};

// Compress image via browser canvas if > 200 KB
const compressImage = async (
  file: File,
  maxBytes: number
): Promise<{ file: File; previewUrl: string }> => {
  if (file.size <= maxBytes) {
    return { file, previewUrl: URL.createObjectURL(file) };
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = async () => {
        let width = img.width;
        let height = img.height;
        const maxDimension = 1200;
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          return reject(new Error('Canvas rendering context not available'));
        }

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const tryBlob = (q: number, scale = 1): Promise<Blob | null> => {
          if (scale < 1) {
            canvas.width = Math.round(width * scale);
            canvas.height = Math.round(height * scale);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          }
          return new Promise((res) => {
            canvas.toBlob((blob) => res(blob), 'image/jpeg', q);
          });
        };

        // Attempt progressive quality reduction
        for (const q of [0.85, 0.7, 0.5, 0.35]) {
          const blob = await tryBlob(q);
          if (blob && blob.size <= maxBytes) {
            const compressedFile = new File(
              [blob],
              file.name.replace(/\.[^.]+$/, '.jpg'),
              { type: 'image/jpeg', lastModified: Date.now() }
            );
            return resolve({
              file: compressedFile,
              previewUrl: URL.createObjectURL(compressedFile),
            });
          }
        }

        // If still > maxBytes, reduce dimensions further
        for (const scale of [0.75, 0.5, 0.35]) {
          const blob = await tryBlob(0.5, scale);
          if (blob && blob.size <= maxBytes) {
            const compressedFile = new File(
              [blob],
              file.name.replace(/\.[^.]+$/, '.jpg'),
              { type: 'image/jpeg', lastModified: Date.now() }
            );
            return resolve({
              file: compressedFile,
              previewUrl: URL.createObjectURL(compressedFile),
            });
          }
        }

        reject(
          new Error(
            `Unable to compress image below 200 KB (current size: ${(file.size / 1024).toFixed(1)} KB). Please choose a smaller image.`
          )
        );
      };
      img.onerror = () => reject(new Error('Failed to load image for processing.'));
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
};

export const AdmissionApply: React.FC = () => {
  const { addToast } = useToast();
  const { isAdmin } = useAdminAuth();

  // Admission Window Status
  const [isAdmissionOpen, setIsAdmissionOpen] = useState<boolean | null>(null);
  const [opensAt, setOpensAt] = useState<string | null>(null);
  const [isCheckingAdmission, setIsCheckingAdmission] = useState<boolean>(true);

  const checkAdmissionWindow = async () => {
    setIsCheckingAdmission(true);
    try {
      const [openRes, settings] = await Promise.all([
        supabase.rpc('is_admission_open'),
        fetchAdmissionSettings(),
      ]);

      setIsAdmissionOpen(Boolean(openRes.data));
      setOpensAt(settings?.opens_at || null);
    } catch (err) {
      console.error('Error checking admission window status:', err);
      setIsAdmissionOpen(false);
    } finally {
      setIsCheckingAdmission(false);
    }
  };

  useEffect(() => {
    checkAdmissionWindow();
    const unsub = subscribeAdmissionSettingsChange(checkAdmissionWindow);
    return unsub;
  }, []);

  const [formData, setFormData] = useState<FormState>(initialFormState);
  const [honeypot, setHoneypot] = useState('');

  // 6 Academic & Identification Files
  const [highschoolMarksheet, setHighschoolMarksheet] = useState<FileState | null>(null);
  const [highschoolCertificate, setHighschoolCertificate] = useState<FileState | null>(null);
  const [intermediateMarksheet, setIntermediateMarksheet] = useState<FileState | null>(null);
  const [intermediateCertificate, setIntermediateCertificate] = useState<FileState | null>(null);
  const [photo, setPhoto] = useState<FileState | null>(null);
  const [signature, setSignature] = useState<FileState | null>(null);

  // Field validation errors
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Submission & Upload state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submissionReference, setSubmissionReference] = useState<string | null>(null);
  const [copiedReference, setCopiedReference] = useState(false);

  // Form reference for programmatic focus
  const formRef = useRef<HTMLFormElement>(null);

  // Handle text & select field changes
  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      const checked = (e.target as HTMLInputElement).checked;
      setFormData((prev) => ({ ...prev, [name]: checked }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }

    // Clear error on edit
    if (errors[name]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  // Handle subject checkbox toggle
  const handleSubjectToggle = (subject: string) => {
    setFormData((prev) => {
      const current = prev.intermediate_subjects;
      const updated = current.includes(subject)
        ? current.filter((s) => s !== subject)
        : [...current, subject];
      return { ...prev, intermediate_subjects: updated };
    });

    if (errors.intermediate_subjects) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next.intermediate_subjects;
        return next;
      });
    }
  };

  // Handle PDF file selection
  const handlePdfUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'highschoolMarksheet' | 'highschoolCertificate' | 'intermediateMarksheet' | 'intermediateCertificate'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset native input so the user can re-select the same file if desired
    e.target.value = '';

    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext !== 'pdf' || (file.type && file.type !== 'application/pdf')) {
      setErrors((prev) => ({
        ...prev,
        [field]: 'Invalid file format. Marksheet/Certificate must be a PDF file.',
      }));
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      setErrors((prev) => ({
        ...prev,
        [field]: `File size is ${(file.size / 1024).toFixed(1)} KB. Maximum allowed size is 200 KB (204,800 bytes).`,
      }));
      return;
    }

    const isValidPdf = await checkPdfMagicBytes(file);
    if (!isValidPdf) {
      setErrors((prev) => ({
        ...prev,
        [field]: 'The file does not appear to be a valid PDF (corrupted header). Please select a genuine PDF.',
      }));
      return;
    }

    // Clear field error and save state
    setErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });

    const fileObj: FileState = {
      file,
      name: file.name,
      size: file.size,
    };

    if (field === 'highschoolMarksheet') setHighschoolMarksheet(fileObj);
    if (field === 'highschoolCertificate') setHighschoolCertificate(fileObj);
    if (field === 'intermediateMarksheet') setIntermediateMarksheet(fileObj);
    if (field === 'intermediateCertificate') setIntermediateCertificate(fileObj);
  };

  // Handle Image (Photo/Signature) selection & auto-compression
  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'photo' | 'signature'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    const ext = file.name.split('.').pop()?.toLowerCase();
    const validExts = ['jpg', 'jpeg', 'png'];
    if (!ext || !validExts.includes(ext)) {
      setErrors((prev) => ({
        ...prev,
        [field]: 'Invalid format. Must be JPG, JPEG, or PNG only.',
      }));
      return;
    }

    try {
      setUploadProgressText(`Processing ${field}...`);
      const { file: processedFile, previewUrl } = await compressImage(file, MAX_FILE_SIZE);

      if (processedFile.size > MAX_FILE_SIZE) {
        setErrors((prev) => ({
          ...prev,
          [field]: `File size is ${(processedFile.size / 1024).toFixed(1)} KB. Maximum allowed size is 200 KB.`,
        }));
        return;
      }

      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });

      const fileObj: FileState = {
        file: processedFile,
        previewUrl,
        name: processedFile.name,
        size: processedFile.size,
      };

      if (field === 'photo') {
        if (photo?.previewUrl) URL.revokeObjectURL(photo.previewUrl);
        setPhoto(fileObj);
      } else {
        if (signature?.previewUrl) URL.revokeObjectURL(signature.previewUrl);
        setSignature(fileObj);
      }
    } catch (err: any) {
      setErrors((prev) => ({
        ...prev,
        [field]: err.message || 'Error processing image file.',
      }));
    } finally {
      setUploadProgressText('');
    }
  };

  // Validate all fields
  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    // 1. Course
    if (!formData.course) {
      newErrors.course = 'Please select a course for admission.';
    }

    // 2. Personal Details
    if (!formData.first_name.trim()) {
      newErrors.first_name = 'First name is required.';
    }
    if (!formData.father_name.trim()) {
      newErrors.father_name = "Father's name is required.";
    }
    if (!formData.dob) {
      newErrors.dob = 'Date of birth is required.';
    } else {
      const birthDate = new Date(formData.dob);
      const today = new Date();
      if (isNaN(birthDate.getTime()) || birthDate >= today) {
        newErrors.dob = 'Please enter a valid past date of birth.';
      }
    }
    if (!formData.gender) {
      newErrors.gender = 'Please select your gender.';
    }
    if (!formData.caste) {
      newErrors.caste = 'Please select your caste category.';
    }

    // 3. Intermediate Details
    if (!formData.intermediate_stream) {
      newErrors.intermediate_stream = 'Please select your Intermediate stream.';
    }
    if (!formData.intermediate_board) {
      newErrors.intermediate_board = 'Please select your passed board.';
    }
    if (!formData.intermediate_subjects || formData.intermediate_subjects.length === 0) {
      newErrors.intermediate_subjects = 'Please select at least one Intermediate subject.';
    }
    if (!formData.intermediate_percentage.trim()) {
      newErrors.intermediate_percentage = 'Intermediate percentage is required.';
    } else {
      const pct = parseFloat(formData.intermediate_percentage);
      if (isNaN(pct) || pct < 0 || pct > 100) {
        newErrors.intermediate_percentage = 'Percentage must be a number between 0.00 and 100.00.';
      }
    }

    // 4. Contact and Address
    const cleanMobile = formData.mobile.replace(/[\s\-+]/g, '').replace(/^91/, '');
    if (!cleanMobile) {
      newErrors.mobile = 'Mobile number is required.';
    } else if (!/^[6-9][0-9]{9}$/.test(cleanMobile)) {
      newErrors.mobile = 'Enter a valid 10-digit Indian mobile number starting with 6-9.';
    }

    if (formData.email.trim()) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
        newErrors.email = 'Please enter a valid email address.';
      }
    }

    if (formData.aadhaar_no.trim()) {
      const cleanAadhaar = formData.aadhaar_no.replace(/[\s\-]/g, '');
      if (!/^\d{12}$/.test(cleanAadhaar)) {
        newErrors.aadhaar_no = 'Aadhaar number must be exactly 12 digits.';
      }
    }

    if (!formData.address.trim()) {
      newErrors.address = 'Permanent address is required.';
    }

    if (!formData.pincode.trim()) {
      newErrors.pincode = 'PIN code is required.';
    } else if (!/^\d{6}$/.test(formData.pincode.trim())) {
      newErrors.pincode = 'PIN code must be exactly 6 digits.';
    }

    if (!formData.state.trim()) {
      newErrors.state = 'Please select your state.';
    }

    if (!formData.district.trim()) {
      newErrors.district = 'District is required.';
    }

    // 5. Academic Documents
    if (!formData.highschool_roll_no.trim()) {
      newErrors.highschool_roll_no = 'High School roll number is required.';
    }
    if (!formData.highschool_year.trim()) {
      newErrors.highschool_year = 'High School passing year is required.';
    }
    if (!highschoolMarksheet) {
      newErrors.highschoolMarksheet = 'High School marksheet PDF is required.';
    }
    if (!highschoolCertificate) {
      newErrors.highschoolCertificate = 'High School certificate PDF is required.';
    }

    if (!formData.intermediate_roll_no.trim()) {
      newErrors.intermediate_roll_no = 'Intermediate roll number is required.';
    }
    if (!formData.intermediate_year.trim()) {
      newErrors.intermediate_year = 'Intermediate passing year is required.';
    }
    if (!intermediateMarksheet) {
      newErrors.intermediateMarksheet = 'Intermediate marksheet PDF is required.';
    }
    if (!intermediateCertificate) {
      newErrors.intermediateCertificate = 'Intermediate certificate PDF is required.';
    }

    // 6. Photo & Signature
    if (!photo) {
      newErrors.photo = 'Passport-size photograph is required.';
    }
    if (!signature) {
      newErrors.signature = 'Candidate signature is required.';
    }

    // 7. Declaration / Consent
    if (!formData.consent) {
      newErrors.consent = 'You must confirm and agree to the declaration statement.';
    }

    setErrors(newErrors);

    if (Object.keys(newErrors).length > 0) {
      // Focus first invalid field
      const fieldOrder = [
        'course',
        'first_name',
        'father_name',
        'dob',
        'gender',
        'caste',
        'intermediate_stream',
        'intermediate_board',
        'intermediate_subjects',
        'intermediate_percentage',
        'mobile',
        'email',
        'aadhaar_no',
        'address',
        'pincode',
        'state',
        'district',
        'highschool_roll_no',
        'highschool_year',
        'highschoolMarksheet',
        'highschoolCertificate',
        'intermediate_roll_no',
        'intermediate_year',
        'intermediateMarksheet',
        'intermediateCertificate',
        'photo',
        'signature',
        'consent',
      ];

      const firstErrorKey = fieldOrder.find((k) => newErrors[k]);
      if (firstErrorKey) {
        const el =
          document.getElementById(firstErrorKey) ||
          document.getElementById(`field-${firstErrorKey}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.focus();
        }
      }
      return false;
    }

    return true;
  };

  // Helper to get extension
  const getExt = (file: File): string => {
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext === 'pdf') return 'pdf';
    if (ext === 'jpg' || ext === 'jpeg') return ext;
    if (ext === 'png') return 'png';
    if (file.type === 'application/pdf') return 'pdf';
    if (file.type === 'image/jpeg') return 'jpg';
    if (file.type === 'image/png') return 'png';
    return 'bin';
  };

  // Form submission handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    // Honeypot check: If filled, show fake success screen without doing anything
    if (honeypot.trim()) {
      setSubmissionReference('CNS-BOTBLCK');
      return;
    }

    if (!validateForm()) {
      addToast({
        type: 'error',
        title: 'Validation Errors',
        message: 'Please resolve the highlighted errors in the form before submitting.',
      });
      return;
    }

    setIsSubmitting(true);
    setUploadProgressText('Initiating submission...');

    const applicationId = crypto.randomUUID();

    try {
      // Ensure all 6 files are present
      if (
        !highschoolMarksheet ||
        !highschoolCertificate ||
        !intermediateMarksheet ||
        !intermediateCertificate ||
        !photo ||
        !signature
      ) {
        throw new Error('All 6 required academic and photo documents must be uploaded.');
      }

      // Check sizes one final time
      const filesToUpload = [
        { kind: 'highschool_marksheet', state: highschoolMarksheet },
        { kind: 'highschool_certificate', state: highschoolCertificate },
        { kind: 'intermediate_marksheet', state: intermediateMarksheet },
        { kind: 'intermediate_certificate', state: intermediateCertificate },
        { kind: 'photo', state: photo },
        { kind: 'signature', state: signature },
      ];

      for (const item of filesToUpload) {
        if (item.state.file.size > MAX_FILE_SIZE) {
          throw new Error(
            `File "${item.state.name}" exceeds the maximum 200 KB limit (${(item.state.file.size / 1024).toFixed(1)} KB). Please choose a smaller file.`
          );
        }
      }

      // Step 3: Upload the 6 files to bucket "admission-docs" at "{id}/{kind}.{ext}"
      const paths: Record<string, string> = {};

      for (let i = 0; i < filesToUpload.length; i++) {
        const { kind, state } = filesToUpload[i];
        const ext = getExt(state.file);
        const filePath = `${applicationId}/${kind}.${ext}`;
        paths[kind] = filePath;

        setUploadProgressText(`Uploading documents (${i + 1} of 6): ${kind.replace(/_/g, ' ')}...`);

        const { error: uploadError } = await supabase.storage
          .from('admission-docs')
          .upload(filePath, state.file, {
            upsert: false,
            contentType: state.file.type || (ext === 'pdf' ? 'application/pdf' : 'image/jpeg'),
          });

        if (uploadError) {
          console.error(`Storage upload failed for ${kind}:`, uploadError);
          throw new Error(
            `Failed to upload ${kind.replace(/_/g, ' ')}. ${uploadError.message || 'Please check your connection and retry.'}`
          );
        }
      }

      // Step 4: Insert row into admission_applications
      setUploadProgressText('Recording application details...');

      const cleanMobile = formData.mobile.replace(/[\s\-+]/g, '').replace(/^91/, '');
      const cleanAadhaar = formData.aadhaar_no.replace(/[\s\-]/g, '');

      const payload = {
        id: applicationId,
        session_year: siteConfig.admissionSession,
        course: formData.course as 'ANM' | 'GNM' | 'B.Sc. Nursing',
        first_name: formData.first_name.trim(),
        surname: formData.surname.trim() || null,
        mother_name: formData.mother_name.trim() || null,
        father_name: formData.father_name.trim(),
        dob: formData.dob,
        gender: formData.gender as 'Male' | 'Female' | 'Other',
        caste: formData.caste as 'GENERAL' | 'SC' | 'ST' | 'OBC' | 'NONE',
        freedom_fighter_dependant: formData.freedom_fighter_dependant,
        handicapped: formData.handicapped,
        intermediate_stream: formData.intermediate_stream,
        intermediate_board: formData.intermediate_board,
        intermediate_subjects: formData.intermediate_subjects,
        english_option: formData.english_option || null,
        intermediate_percentage: parseFloat(formData.intermediate_percentage),
        mobile: cleanMobile,
        email: formData.email.trim() || null,
        aadhaar_no: cleanAadhaar || null,
        address: formData.address.trim(),
        pincode: formData.pincode.trim(),
        country: 'INDIA',
        state: formData.state,
        district: formData.district.trim(),
        highschool_roll_no: formData.highschool_roll_no.trim(),
        highschool_year: parseInt(formData.highschool_year, 10),
        intermediate_roll_no: formData.intermediate_roll_no.trim(),
        intermediate_year: parseInt(formData.intermediate_year, 10),
        highschool_marksheet_path: paths.highschool_marksheet,
        highschool_certificate_path: paths.highschool_certificate,
        intermediate_marksheet_path: paths.intermediate_marksheet,
        intermediate_certificate_path: paths.intermediate_certificate,
        photo_path: paths.photo,
        signature_path: paths.signature,
        consent: true,
      };

      const { error: insertError } = await supabase
        .from('admission_applications')
        .insert(payload);

      if (insertError) {
        console.error('Database insert error:', insertError);
        throw new Error(
          'Failed to save your admission application. Please click Retry below to submit again.'
        );
      }

      // Step 5: Success Confirmation
      const refNumber = 'CNS-' + applicationId.slice(0, 8).toUpperCase();
      setSubmissionReference(refNumber);

      // Clean up object URLs
      if (photo?.previewUrl) URL.revokeObjectURL(photo.previewUrl);
      if (signature?.previewUrl) URL.revokeObjectURL(signature.previewUrl);

      // Reset form state
      setFormData(initialFormState);
      setHighschoolMarksheet(null);
      setHighschoolCertificate(null);
      setIntermediateMarksheet(null);
      setIntermediateCertificate(null);
      setPhoto(null);
      setSignature(null);

      addToast({
        type: 'success',
        title: 'Application Submitted!',
        message: `Your admission reference number is ${refNumber}.`,
        duration: 7000,
      });

      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      console.error('Admission submission error:', err);

      let hasClosed = false;
      try {
        const { data: openCheck } = await supabase.rpc('is_admission_open');
        if (openCheck === false) {
          hasClosed = true;
          setIsAdmissionOpen(false);
        }
      } catch (checkErr) {
        // ignore check error
      }

      const rawMsg = err?.message || '';
      if (
        hasClosed ||
        rawMsg.toLowerCase().includes('is_admission_open') ||
        (rawMsg.toLowerCase().includes('admission') && rawMsg.toLowerCase().includes('closed'))
      ) {
        const closedMsg = 'Applications have just closed';
        setSubmitError(closedMsg);
        addToast({
          type: 'error',
          title: 'Applications Closed',
          message: closedMsg,
          duration: 9000,
        });
      } else {
        const msg = rawMsg || 'An unexpected error occurred while processing your application.';
        setSubmitError(msg);
        addToast({
          type: 'error',
          title: 'Submission Failed',
          message: msg,
          duration: 8000,
        });
      }
      // Note: Data is retained on screen (formData and uploaded file states are not wiped on failure)
    } finally {
      setIsSubmitting(false);
      setUploadProgressText('');
    }
  };

  const copyRefToClipboard = () => {
    if (submissionReference) {
      navigator.clipboard.writeText(submissionReference);
      setCopiedReference(true);
      setTimeout(() => setCopiedReference(false), 2500);
      addToast({
        type: 'info',
        title: 'Copied',
        message: 'Application Reference Number copied to clipboard.',
      });
    }
  };

  return (
    <div className="flex flex-col">
      <SEO
        title="Admission Application Form"
        description="Official online candidate admission application form for ANM, GNM, and B.Sc. Nursing programs at C.N.S. Paramedical and Nursing College, Kannauj."
      />

      {/* Hero Header Strip */}
      <div className="bg-navy-dark text-white py-10 md:py-14 border-b-4 border-brand">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <Badge variant="accent" size="sm" className="mb-3">
              Academic Session {siteConfig.admissionSession}
            </Badge>
            <h1 className="text-3xl md:text-5xl font-extrabold text-white tracking-tight mb-2">
              Admission Application Form
            </h1>
            <p className="text-slate-300 text-sm md:text-base leading-relaxed">
              Official student registration form for C.N.S. Paramedical & Nursing College. Submit your academic background and documents below.
            </p>
          </div>
        </div>
      </div>

      <Section id="application-container" bgVariant="surface" className="py-8 sm:py-12">
        <div className="max-w-4xl mx-auto">
          {/* CHECKING STATUS SKELETON */}
          {isCheckingAdmission && isAdmissionOpen === null ? (
            <div className="space-y-6">
              <Card variant="default" padding="lg" className="animate-pulse">
                <div className="h-6 bg-border-subtle rounded w-1/4 mb-4" />
                <div className="h-4 bg-border-subtle rounded w-1/2 mb-6" />
                <div className="h-48 bg-surface-light rounded-lg border border-border-subtle" />
              </Card>
            </div>
          ) : submissionReference ? (
            /* SUCCESS CONFIRMATION SCREEN */
            <Card
              variant="surface-light"
              padding="lg"
              className="border-t-4 border-t-status-success shadow-xl text-center"
            >
              <div className="w-16 h-16 rounded-full bg-status-success-soft text-status-success flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-10 h-10" aria-hidden="true" />
              </div>

              <Badge variant="accent" size="md" className="mb-3">
                Application Received Successfully
              </Badge>

              <h2 className="text-2xl sm:text-3xl font-extrabold text-navy mb-2">
                Congratulations! Your Application has been Recorded
              </h2>

              <p className="text-sm sm:text-base text-ink-muted max-w-xl mx-auto mb-6">
                Your admission application for session <strong className="text-ink">{siteConfig.admissionSession}</strong> has been received by C.N.S. Paramedical and Nursing College.
              </p>

              {/* Reference Card */}
              <div className="bg-surface rounded-xl p-6 border-2 border-dashed border-brand/40 max-w-md mx-auto mb-8 shadow-xs">
                <span className="text-2xs uppercase tracking-wider font-bold text-ink-light block mb-1">
                  Application Reference Number
                </span>
                <div className="font-mono text-2xl sm:text-3xl font-black text-brand tracking-widest my-2 select-all">
                  {submissionReference}
                </div>
                <div className="flex items-center justify-center gap-2 mt-3">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={copyRefToClipboard}
                    leftIcon={<Copy className="w-4 h-4" aria-hidden="true" />}
                  >
                    {copiedReference ? 'Copied!' : 'Copy Reference'}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => window.print()}
                    leftIcon={<Printer className="w-4 h-4" aria-hidden="true" />}
                  >
                    Print
                  </Button>
                </div>
              </div>

              {/* Next Steps Card */}
              <div className="bg-brand-faint/50 rounded-xl p-5 border border-brand/20 text-left max-w-xl mx-auto mb-8 text-xs sm:text-sm space-y-3">
                <h3 className="font-bold text-navy flex items-center gap-2 text-sm sm:text-base">
                  <Sparkles className="w-4 h-4 text-brand" aria-hidden="true" />
                  <span>Important Next Steps</span>
                </h3>
                <ul className="space-y-2 text-ink">
                  <li className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-brand mt-1.5 shrink-0" aria-hidden="true" />
                    <span>
                      Our admissions committee will verify your marks and eligibility against U.P. State Medical Faculty / INC guidelines.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-brand mt-1.5 shrink-0" aria-hidden="true" />
                    <span>
                      The college will contact you on your registered mobile number regarding counseling schedule and seat confirmation.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-brand mt-1.5 shrink-0" aria-hidden="true" />
                    <span>
                      For immediate assistance, you may contact the admissions helpdesk at{' '}
                      <a
                        href={`tel:${siteConfig.contact.phone.replace(/[^0-9+]/g, '')}`}
                        className="font-bold text-brand hover:underline"
                      >
                        {siteConfig.contact.phone}
                      </a>.
                    </span>
                  </li>
                </ul>
              </div>

              {/* Actions */}
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                <Link to="/" className="w-full sm:w-auto">
                  <Button variant="accent" size="lg" className="w-full sm:w-auto shadow-md">
                    Return to College Home
                  </Button>
                </Link>
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  className="w-full sm:w-auto"
                  onClick={() => setSubmissionReference(null)}
                >
                  Submit Another Application
                </Button>
              </div>
            </Card>
          ) : !isAdmissionOpen && !isAdmin ? (
            /* APPLICATIONS ARE CURRENTLY CLOSED SCREEN */
            <Card
              variant="surface-light"
              padding="lg"
              className="border-t-4 border-t-amber-500 shadow-xl text-center max-w-2xl mx-auto py-12"
            >
              <div className="w-16 h-16 rounded-full bg-amber-500/10 text-amber-500 flex items-center justify-center mx-auto mb-4">
                <Lock className="w-8 h-8" aria-hidden="true" />
              </div>

              <Badge variant="warning" size="md" className="mb-3 font-bold">
                Admissions Closed
              </Badge>

              <h2 className="text-2xl sm:text-3xl font-extrabold text-navy mb-3">
                Applications are currently closed
              </h2>

              {opensAt && new Date(opensAt).getTime() > Date.now() ? (
                <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-4 mb-6 max-w-md mx-auto text-xs sm:text-sm text-ink">
                  <p className="font-semibold text-amber-800 flex items-center justify-center gap-1.5 mb-1">
                    <Clock className="w-4 h-4 text-amber-600" />
                    <span>Scheduled Opening</span>
                  </p>
                  <p>
                    Applications are scheduled to open on <strong className="font-bold">{formatIstDate(opensAt)}</strong>.
                  </p>
                </div>
              ) : (
                <p className="text-sm sm:text-base text-ink-muted max-w-md mx-auto mb-6 leading-relaxed">
                  The online application window for C.N.S. Paramedical & Nursing College is currently closed. For inquiries about upcoming admissions or seat availability, please contact our admissions desk.
                </p>
              )}

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                <Link to="/" className="w-full sm:w-auto">
                  <Button variant="accent" size="lg" className="w-full sm:w-auto" leftIcon={<Home className="w-4 h-4" />}>
                    Back to Home
                  </Button>
                </Link>
                <Link to="/contact" className="w-full sm:w-auto">
                  <Button variant="secondary" size="lg" className="w-full sm:w-auto">
                    Contact Admissions Desk
                  </Button>
                </Link>
              </div>
            </Card>
          ) : (
            /* APPLICATION FORM */
            <form
              ref={formRef}
              onSubmit={handleSubmit}
              noValidate
              className="space-y-8"
              aria-label="Online Admission Application Form"
            >
              {/* Admin Preview Banner when applications are closed for students */}
              {!isAdmissionOpen && isAdmin && (
                <div
                  role="alert"
                  className="p-4 rounded-xl bg-amber-50 border-2 border-amber-400 text-amber-900 flex items-start gap-3 shadow-sm"
                >
                  <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-bold text-sm sm:text-base">
                      Admin preview: applications are closed for students
                    </h3>
                    <p className="text-xs sm:text-sm text-amber-800 mt-0.5">
                      You are viewing the application form with administrator privileges. Public visitors currently see the closed notice. The submit button is disabled in preview mode.
                    </p>
                  </div>
                </div>
              )}

              {/* Hidden Anti-Spam Honeypot Field */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="website_url">Leave this field blank</label>
                <input
                  type="text"
                  id="website_url"
                  name="website_url"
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
                  className="p-4 rounded-xl bg-status-error-soft border border-status-error/40 text-ink flex items-start gap-3 shadow-sm animate-in fade-in"
                >
                  <AlertCircle className="w-5 h-5 text-status-error shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="flex-1 text-sm">
                    <p className="font-bold text-status-error">Application Submission Error</p>
                    <p className="text-xs sm:text-sm mt-0.5">{submitError}</p>
                    {submitError !== 'Applications have just closed' && (
                      <div className="mt-3">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={handleSubmit}
                          disabled={isSubmitting}
                        >
                          Retry Submission
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* SECTION 1: COURSE SELECTION */}
              <Card variant="default" padding="lg" className="border-t-4 border-t-brand shadow-card">
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant="accent" size="sm">
                      Section 1 of 7
                    </Badge>
                    <span className="text-xs font-semibold text-ink-muted">
                      Academic Session: <strong className="text-brand">{siteConfig.admissionSession}</strong> (Read-Only)
                    </span>
                  </div>
                  <CardTitle className="text-xl sm:text-2xl mt-1">
                    Select Course for Admission
                  </CardTitle>
                  <p className="text-xs sm:text-sm text-ink-muted">
                    Choose the diploma or degree program you are applying for.
                  </p>
                </CardHeader>

                <CardContent className="mt-4">
                  <div id="field-course" tabIndex={-1} className="outline-none">
                    <Select
                      id="course"
                      name="course"
                      label="Program of Study"
                      required
                      value={formData.course}
                      onChange={handleInputChange}
                      error={errors.course}
                      placeholder="-- Select Nursing Program --"
                      options={[
                        { label: 'ANM (Auxiliary Nurse Midwifery) - 2 Years', value: 'ANM' },
                        { label: 'GNM (General Nursing and Midwifery) - 3 Years', value: 'GNM' },
                        { label: 'B.Sc. Nursing (Degree) - 4 Years', value: 'B.Sc. Nursing' },
                      ]}
                    />
                  </div>
                </CardContent>
              </Card>

              {/* SECTION 2: PERSONAL DETAILS */}
              <Card variant="default" padding="lg" className="border-t-4 border-t-brand shadow-card">
                <CardHeader>
                  <Badge variant="accent" size="sm" className="mb-1">
                    Section 2 of 7
                  </Badge>
                  <CardTitle className="text-xl sm:text-2xl">
                    Personal Information
                  </CardTitle>
                  <p className="text-xs sm:text-sm text-ink-muted">
                    Enter your name and family background exactly as recorded on your official High School marksheet.
                  </p>
                </CardHeader>

                <CardContent className="mt-4 space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div id="field-first_name" tabIndex={-1} className="outline-none">
                      <Input
                        id="first_name"
                        name="first_name"
                        label="First Name"
                        required
                        value={formData.first_name}
                        onChange={handleInputChange}
                        error={errors.first_name}
                        placeholder="e.g. Rahul"
                      />
                    </div>
                    <div>
                      <Input
                        id="surname"
                        name="surname"
                        label="Surname"
                        value={formData.surname}
                        onChange={handleInputChange}
                        placeholder="e.g. Sharma (Optional)"
                        helperText="Optional"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div id="field-father_name" tabIndex={-1} className="outline-none">
                      <Input
                        id="father_name"
                        name="father_name"
                        label="Father's Name"
                        required
                        value={formData.father_name}
                        onChange={handleInputChange}
                        error={errors.father_name}
                        placeholder="e.g. Rajesh Sharma"
                      />
                    </div>
                    <div>
                      <Input
                        id="mother_name"
                        name="mother_name"
                        label="Mother's Name"
                        value={formData.mother_name}
                        onChange={handleInputChange}
                        placeholder="e.g. Sunita Sharma (Optional)"
                        helperText="Optional"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                    <div id="field-dob" tabIndex={-1} className="outline-none">
                      <Input
                        id="dob"
                        name="dob"
                        type="date"
                        label="Date of Birth"
                        required
                        max={new Date().toISOString().split('T')[0]}
                        value={formData.dob}
                        onChange={handleInputChange}
                        error={errors.dob}
                        helperText="Must match your 10th Class certificate"
                      />
                    </div>

                    {/* Gender Radio Group */}
                    <fieldset
                      id="field-gender"
                      tabIndex={-1}
                      className="border border-border-subtle rounded-lg p-3 bg-surface-light outline-none"
                    >
                      <legend className="text-sm font-semibold text-ink px-1">
                        Gender <span className="text-status-error">*</span>
                      </legend>
                      <div className="flex items-center gap-4 mt-2">
                        {(['Male', 'Female', 'Other'] as const).map((g) => (
                          <label key={g} className="flex items-center gap-1.5 text-xs sm:text-sm font-medium text-ink cursor-pointer">
                            <input
                              type="radio"
                              name="gender"
                              value={g}
                              checked={formData.gender === g}
                              onChange={handleInputChange}
                              className="w-4 h-4 text-brand focus-ring"
                            />
                            <span>{g}</span>
                          </label>
                        ))}
                      </div>
                      {errors.gender && (
                        <p className="text-xs text-status-error mt-1.5" role="alert">
                          {errors.gender}
                        </p>
                      )}
                    </fieldset>
                  </div>

                  {/* Caste Radio Group */}
                  <fieldset
                    id="field-caste"
                    tabIndex={-1}
                    className="border border-border-subtle rounded-lg p-3 bg-surface-light outline-none"
                  >
                    <legend className="text-sm font-semibold text-ink px-1">
                      Caste Category <span className="text-status-error">*</span>
                    </legend>
                    <div className="flex flex-wrap items-center gap-4 mt-2">
                      {(['GENERAL', 'OBC', 'SC', 'ST', 'NONE'] as const).map((c) => (
                        <label key={c} className="flex items-center gap-1.5 text-xs sm:text-sm font-medium text-ink cursor-pointer">
                          <input
                            type="radio"
                            name="caste"
                            value={c}
                            checked={formData.caste === c}
                            onChange={handleInputChange}
                            className="w-4 h-4 text-brand focus-ring"
                          />
                          <span>{c}</span>
                        </label>
                      ))}
                    </div>
                    {errors.caste && (
                      <p className="text-xs text-status-error mt-1.5" role="alert">
                        {errors.caste}
                      </p>
                    )}
                  </fieldset>

                  {/* Special Reservation Checkboxes */}
                  <div className="pt-2 border-t border-border-subtle">
                    <span className="block text-xs font-bold uppercase tracking-wider text-ink-light mb-2">
                      Special Reservation (If applicable)
                    </span>
                    <div className="flex flex-wrap gap-6">
                      <label className="flex items-center gap-2 text-xs sm:text-sm font-medium text-ink cursor-pointer">
                        <input
                          type="checkbox"
                          name="freedom_fighter_dependant"
                          checked={formData.freedom_fighter_dependant}
                          onChange={handleInputChange}
                          className="w-4 h-4 rounded text-brand focus-ring"
                        />
                        <span>Freedom Fighter Dependant</span>
                      </label>

                      <label className="flex items-center gap-2 text-xs sm:text-sm font-medium text-ink cursor-pointer">
                        <input
                          type="checkbox"
                          name="handicapped"
                          checked={formData.handicapped}
                          onChange={handleInputChange}
                          className="w-4 h-4 rounded text-brand focus-ring"
                        />
                        <span>Handicapped / PwD</span>
                      </label>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* SECTION 3: INTERMEDIATE (10+2) DETAILS */}
              <Card variant="default" padding="lg" className="border-t-4 border-t-brand shadow-card">
                <CardHeader>
                  <Badge variant="accent" size="sm" className="mb-1">
                    Section 3 of 7
                  </Badge>
                  <CardTitle className="text-xl sm:text-2xl">
                    Intermediate (Class 12th) Academic Details
                  </CardTitle>
                  <p className="text-xs sm:text-sm text-ink-muted">
                    Provide the stream, board, subjects, and aggregate marks obtained in 10+2.
                  </p>
                </CardHeader>

                <CardContent className="mt-4 space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div id="field-intermediate_stream" tabIndex={-1} className="outline-none">
                      <Select
                        id="intermediate_stream"
                        name="intermediate_stream"
                        label="Intermediate Stream"
                        required
                        value={formData.intermediate_stream}
                        onChange={handleInputChange}
                        error={errors.intermediate_stream}
                        placeholder="-- Select 12th Stream --"
                        options={INTERMEDIATE_STREAMS.map((s) => ({ label: s, value: s }))}
                      />
                    </div>

                    <div id="field-intermediate_board" tabIndex={-1} className="outline-none">
                      <Select
                        id="intermediate_board"
                        name="intermediate_board"
                        label="Passed Education Board"
                        required
                        value={formData.intermediate_board}
                        onChange={handleInputChange}
                        error={errors.intermediate_board}
                        placeholder="-- Select Board --"
                        options={INTERMEDIATE_BOARDS.map((b) => ({ label: b, value: b }))}
                      />
                    </div>
                  </div>

                  {/* Intermediate Subjects Checkboxes */}
                  <fieldset
                    id="field-intermediate_subjects"
                    tabIndex={-1}
                    className="border border-border-subtle rounded-lg p-4 bg-surface-light outline-none"
                  >
                    <legend className="text-sm font-semibold text-ink px-1">
                      Intermediate Subjects Passed <span className="text-status-error">*</span>
                    </legend>
                    <p className="text-xs text-ink-muted mb-3 px-1">
                      Select all subjects that appear on your Class 12th marksheet.
                    </p>

                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                      {INTERMEDIATE_SUBJECTS.map((sub) => {
                        const isChecked = formData.intermediate_subjects.includes(sub);
                        return (
                          <label
                            key={sub}
                            className={`flex items-start gap-2 p-2 rounded border text-xs cursor-pointer transition-colors ${
                              isChecked
                                ? 'bg-brand-faint/80 border-brand/50 text-brand font-semibold'
                                : 'bg-surface border-border-subtle hover:bg-surface-muted text-ink'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => handleSubjectToggle(sub)}
                              className="w-4 h-4 mt-0.5 rounded text-brand focus-ring shrink-0"
                            />
                            <span className="leading-tight">{sub}</span>
                          </label>
                        );
                      })}
                    </div>

                    {errors.intermediate_subjects && (
                      <p className="text-xs text-status-error mt-2 px-1" role="alert">
                        {errors.intermediate_subjects}
                      </p>
                    )}
                  </fieldset>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                    {/* English Option */}
                    <fieldset className="border border-border-subtle rounded-lg p-3 bg-surface-light">
                      <legend className="text-sm font-semibold text-ink px-1">
                        English Language Option
                      </legend>
                      <div className="flex flex-col gap-2 mt-2 text-xs sm:text-sm">
                        {(['English Core', 'English Elective', 'Without English'] as const).map((opt) => (
                          <label key={opt} className="flex items-center gap-2 cursor-pointer font-medium text-ink">
                            <input
                              type="radio"
                              name="english_option"
                              value={opt}
                              checked={formData.english_option === opt}
                              onChange={handleInputChange}
                              className="w-4 h-4 text-brand focus-ring"
                            />
                            <span>{opt}</span>
                          </label>
                        ))}
                      </div>
                    </fieldset>

                    {/* Intermediate Percentage */}
                    <div id="field-intermediate_percentage" tabIndex={-1} className="outline-none">
                      <Input
                        id="intermediate_percentage"
                        name="intermediate_percentage"
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        label="Intermediate Aggregate Percentage (%)"
                        required
                        value={formData.intermediate_percentage}
                        onChange={handleInputChange}
                        error={errors.intermediate_percentage}
                        placeholder="e.g. 78.50"
                        helperText="0.00 to 100.00 (up to 2 decimals)"
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* SECTION 4: CONTACT & ADDRESS */}
              <Card variant="default" padding="lg" className="border-t-4 border-t-brand shadow-card">
                <CardHeader>
                  <Badge variant="accent" size="sm" className="mb-1">
                    Section 4 of 7
                  </Badge>
                  <CardTitle className="text-xl sm:text-2xl">
                    Contact & Residential Address
                  </CardTitle>
                  <p className="text-xs sm:text-sm text-ink-muted">
                    Ensure your mobile number is active. The college will communicate admission notifications via SMS/Call.
                  </p>
                </CardHeader>

                <CardContent className="mt-4 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div id="field-mobile" tabIndex={-1} className="outline-none">
                      <Input
                        id="mobile"
                        name="mobile"
                        type="tel"
                        label="Mobile Number"
                        required
                        value={formData.mobile}
                        onChange={handleInputChange}
                        error={errors.mobile}
                        placeholder="10-digit number"
                        helperText="Must start with 6, 7, 8, or 9"
                      />
                    </div>

                    <div id="field-email" tabIndex={-1} className="outline-none">
                      <Input
                        id="email"
                        name="email"
                        type="email"
                        label="Email Address"
                        value={formData.email}
                        onChange={handleInputChange}
                        error={errors.email}
                        placeholder="candidate@example.com (Optional)"
                        helperText="Optional"
                      />
                    </div>

                    <div id="field-aadhaar_no" tabIndex={-1} className="outline-none">
                      <Input
                        id="aadhaar_no"
                        name="aadhaar_no"
                        label="Aadhaar Number (12 Digits)"
                        value={formData.aadhaar_no}
                        onChange={handleInputChange}
                        error={errors.aadhaar_no}
                        placeholder="123456789012 (Optional)"
                        helperText="Optional. Enter only if the college asks for it."
                      />
                    </div>
                  </div>

                  <div id="field-address" tabIndex={-1} className="outline-none">
                    <Input
                      id="address"
                      name="address"
                      label="Permanent Full Address"
                      required
                      value={formData.address}
                      onChange={handleInputChange}
                      error={errors.address}
                      placeholder="Village/Mohalla, Post, Tehsil, Landmark"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                    <div>
                      <Input
                        id="country"
                        name="country"
                        label="Country"
                        value="INDIA"
                        disabled
                        readOnly
                        className="bg-surface-muted text-ink-muted cursor-not-allowed"
                      />
                    </div>

                    <div id="field-state" tabIndex={-1} className="outline-none">
                      <Select
                        id="state"
                        name="state"
                        label="State / Union Territory"
                        required
                        value={formData.state}
                        onChange={handleInputChange}
                        error={errors.state}
                        options={INDIAN_STATES.map((s) => ({ label: s, value: s }))}
                      />
                    </div>

                    <div id="field-district" tabIndex={-1} className="outline-none">
                      <Input
                        id="district"
                        name="district"
                        label="District"
                        required
                        value={formData.district}
                        onChange={handleInputChange}
                        error={errors.district}
                        placeholder="e.g. Kannauj"
                      />
                    </div>

                    <div id="field-pincode" tabIndex={-1} className="outline-none">
                      <Input
                        id="pincode"
                        name="pincode"
                        label="PIN Code"
                        required
                        maxLength={6}
                        value={formData.pincode}
                        onChange={handleInputChange}
                        error={errors.pincode}
                        placeholder="e.g. 209722"
                        helperText="6 numeric digits"
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* SECTION 5: ACADEMIC DOCUMENTS (10th & 12th) */}
              <Card variant="default" padding="lg" className="border-t-4 border-t-brand shadow-card">
                <CardHeader>
                  <Badge variant="accent" size="sm" className="mb-1">
                    Section 5 of 7
                  </Badge>
                  <CardTitle className="text-xl sm:text-2xl">
                    Academic Certificates & Marksheets (PDF Only)
                  </CardTitle>
                  <p className="text-xs sm:text-sm text-ink-muted">
                    Upload verified PDF scans of your High School and Intermediate documents. Max size: 200 KB per file.
                  </p>
                </CardHeader>

                <CardContent className="mt-4 space-y-6">
                  {/* High School Section */}
                  <div className="bg-surface-light p-4 rounded-xl border border-border-subtle space-y-4">
                    <h3 className="font-bold text-navy text-sm sm:text-base flex items-center gap-2">
                      <FileCheck className="w-4 h-4 text-brand" aria-hidden="true" />
                      <span>High School (10th Standard) Details & Scans</span>
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div id="field-highschool_roll_no" tabIndex={-1} className="outline-none">
                        <Input
                          id="highschool_roll_no"
                          name="highschool_roll_no"
                          label="10th Roll Number"
                          required
                          value={formData.highschool_roll_no}
                          onChange={handleInputChange}
                          error={errors.highschool_roll_no}
                          placeholder="e.g. 1234567"
                        />
                      </div>

                      <div id="field-highschool_year" tabIndex={-1} className="outline-none">
                        <Select
                          id="highschool_year"
                          name="highschool_year"
                          label="Year of Passing (10th)"
                          required
                          value={formData.highschool_year}
                          onChange={handleInputChange}
                          error={errors.highschool_year}
                          placeholder="-- Select Passing Year --"
                          options={PASSING_YEARS.map((y) => ({ label: y, value: y }))}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                      {/* High School Marksheet PDF */}
                      <div id="field-highschoolMarksheet" tabIndex={-1} className="outline-none">
                        <label className="block text-sm font-semibold text-ink mb-1">
                          10th Marksheet (PDF) <span className="text-status-error">*</span>
                        </label>
                        <p className="text-2xs text-ink-light mb-2">
                          PDF only, maximum 200 KB (204,800 bytes)
                        </p>

                        {highschoolMarksheet ? (
                          <div className="flex items-center justify-between p-2.5 rounded-lg bg-surface border border-brand/30 shadow-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <FileText className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-ink truncate">{highschoolMarksheet.name}</p>
                                <p className="text-3xs text-ink-muted">{(highschoolMarksheet.size / 1024).toFixed(1)} KB</p>
                              </div>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setHighschoolMarksheet(null)}
                              className="text-status-error hover:bg-status-error-soft p-1 h-auto"
                              aria-label="Remove 10th Marksheet file"
                            >
                              <X className="w-4 h-4" />
                            </Button>
                          </div>
                        ) : (
                          <label className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-border rounded-lg bg-surface hover:bg-surface-muted cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-brand">
                            <Upload className="w-5 h-5 text-brand mb-1" aria-hidden="true" />
                            <span className="text-xs font-semibold text-brand">Choose Marksheet PDF</span>
                            <input
                              type="file"
                              accept=".pdf,application/pdf"
                              onChange={(e) => handlePdfUpload(e, 'highschoolMarksheet')}
                              className="sr-only"
                              aria-describedby={errors.highschoolMarksheet ? 'highschoolMarksheet-error' : undefined}
                            />
                          </label>
                        )}
                        {errors.highschoolMarksheet && (
                          <p id="highschoolMarksheet-error" className="text-xs text-status-error mt-1" role="alert">
                            {errors.highschoolMarksheet}
                          </p>
                        )}
                      </div>

                      {/* High School Certificate PDF */}
                      <div id="field-highschoolCertificate" tabIndex={-1} className="outline-none">
                        <label className="block text-sm font-semibold text-ink mb-1">
                          10th Passing Certificate (PDF) <span className="text-status-error">*</span>
                        </label>
                        <p className="text-2xs text-ink-light mb-2">
                          PDF only, maximum 200 KB (204,800 bytes)
                        </p>

                        {highschoolCertificate ? (
                          <div className="flex items-center justify-between p-2.5 rounded-lg bg-surface border border-brand/30 shadow-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <FileText className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-ink truncate">{highschoolCertificate.name}</p>
                                <p className="text-3xs text-ink-muted">{(highschoolCertificate.size / 1024).toFixed(1)} KB</p>
                              </div>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setHighschoolCertificate(null)}
                              className="text-status-error hover:bg-status-error-soft p-1 h-auto"
                              aria-label="Remove 10th Certificate file"
                            >
                              <X className="w-4 h-4" />
                            </Button>
                          </div>
                        ) : (
                          <label className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-border rounded-lg bg-surface hover:bg-surface-muted cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-brand">
                            <Upload className="w-5 h-5 text-brand mb-1" aria-hidden="true" />
                            <span className="text-xs font-semibold text-brand">Choose Certificate PDF</span>
                            <input
                              type="file"
                              accept=".pdf,application/pdf"
                              onChange={(e) => handlePdfUpload(e, 'highschoolCertificate')}
                              className="sr-only"
                              aria-describedby={errors.highschoolCertificate ? 'highschoolCertificate-error' : undefined}
                            />
                          </label>
                        )}
                        {errors.highschoolCertificate && (
                          <p id="highschoolCertificate-error" className="text-xs text-status-error mt-1" role="alert">
                            {errors.highschoolCertificate}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Intermediate Section */}
                  <div className="bg-surface-light p-4 rounded-xl border border-border-subtle space-y-4">
                    <h3 className="font-bold text-navy text-sm sm:text-base flex items-center gap-2">
                      <FileCheck className="w-4 h-4 text-brand" aria-hidden="true" />
                      <span>Intermediate (12th Standard) Details & Scans</span>
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div id="field-intermediate_roll_no" tabIndex={-1} className="outline-none">
                        <Input
                          id="intermediate_roll_no"
                          name="intermediate_roll_no"
                          label="12th Roll Number"
                          required
                          value={formData.intermediate_roll_no}
                          onChange={handleInputChange}
                          error={errors.intermediate_roll_no}
                          placeholder="e.g. 7654321"
                        />
                      </div>

                      <div id="field-intermediate_year" tabIndex={-1} className="outline-none">
                        <Select
                          id="intermediate_year"
                          name="intermediate_year"
                          label="Year of Passing (12th)"
                          required
                          value={formData.intermediate_year}
                          onChange={handleInputChange}
                          error={errors.intermediate_year}
                          placeholder="-- Select Passing Year --"
                          options={PASSING_YEARS.map((y) => ({ label: y, value: y }))}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                      {/* Intermediate Marksheet PDF */}
                      <div id="field-intermediateMarksheet" tabIndex={-1} className="outline-none">
                        <label className="block text-sm font-semibold text-ink mb-1">
                          12th Marksheet (PDF) <span className="text-status-error">*</span>
                        </label>
                        <p className="text-2xs text-ink-light mb-2">
                          PDF only, maximum 200 KB (204,800 bytes)
                        </p>

                        {intermediateMarksheet ? (
                          <div className="flex items-center justify-between p-2.5 rounded-lg bg-surface border border-brand/30 shadow-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <FileText className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-ink truncate">{intermediateMarksheet.name}</p>
                                <p className="text-3xs text-ink-muted">{(intermediateMarksheet.size / 1024).toFixed(1)} KB</p>
                              </div>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setIntermediateMarksheet(null)}
                              className="text-status-error hover:bg-status-error-soft p-1 h-auto"
                              aria-label="Remove 12th Marksheet file"
                            >
                              <X className="w-4 h-4" />
                            </Button>
                          </div>
                        ) : (
                          <label className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-border rounded-lg bg-surface hover:bg-surface-muted cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-brand">
                            <Upload className="w-5 h-5 text-brand mb-1" aria-hidden="true" />
                            <span className="text-xs font-semibold text-brand">Choose Marksheet PDF</span>
                            <input
                              type="file"
                              accept=".pdf,application/pdf"
                              onChange={(e) => handlePdfUpload(e, 'intermediateMarksheet')}
                              className="sr-only"
                              aria-describedby={errors.intermediateMarksheet ? 'intermediateMarksheet-error' : undefined}
                            />
                          </label>
                        )}
                        {errors.intermediateMarksheet && (
                          <p id="intermediateMarksheet-error" className="text-xs text-status-error mt-1" role="alert">
                            {errors.intermediateMarksheet}
                          </p>
                        )}
                      </div>

                      {/* Intermediate Certificate PDF */}
                      <div id="field-intermediateCertificate" tabIndex={-1} className="outline-none">
                        <label className="block text-sm font-semibold text-ink mb-1">
                          12th Passing Certificate (PDF) <span className="text-status-error">*</span>
                        </label>
                        <p className="text-2xs text-ink-light mb-2">
                          PDF only, maximum 200 KB (204,800 bytes)
                        </p>

                        {intermediateCertificate ? (
                          <div className="flex items-center justify-between p-2.5 rounded-lg bg-surface border border-brand/30 shadow-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <FileText className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-ink truncate">{intermediateCertificate.name}</p>
                                <p className="text-3xs text-ink-muted">{(intermediateCertificate.size / 1024).toFixed(1)} KB</p>
                              </div>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setIntermediateCertificate(null)}
                              className="text-status-error hover:bg-status-error-soft p-1 h-auto"
                              aria-label="Remove 12th Certificate file"
                            >
                              <X className="w-4 h-4" />
                            </Button>
                          </div>
                        ) : (
                          <label className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-border rounded-lg bg-surface hover:bg-surface-muted cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-brand">
                            <Upload className="w-5 h-5 text-brand mb-1" aria-hidden="true" />
                            <span className="text-xs font-semibold text-brand">Choose Certificate PDF</span>
                            <input
                              type="file"
                              accept=".pdf,application/pdf"
                              onChange={(e) => handlePdfUpload(e, 'intermediateCertificate')}
                              className="sr-only"
                              aria-describedby={errors.intermediateCertificate ? 'intermediateCertificate-error' : undefined}
                            />
                          </label>
                        )}
                        {errors.intermediateCertificate && (
                          <p id="intermediateCertificate-error" className="text-xs text-status-error mt-1" role="alert">
                            {errors.intermediateCertificate}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* SECTION 6: PHOTO & SIGNATURE */}
              <Card variant="default" padding="lg" className="border-t-4 border-t-brand shadow-card">
                <CardHeader>
                  <Badge variant="accent" size="sm" className="mb-1">
                    Section 6 of 7
                  </Badge>
                  <CardTitle className="text-xl sm:text-2xl">
                    Candidate Photo & Signature (Image Scans)
                  </CardTitle>
                  <p className="text-xs sm:text-sm text-ink-muted">
                    Upload passport photo and handwritten signature. JPG, JPEG, or PNG up to 200 KB (larger images are automatically compressed).
                  </p>
                </CardHeader>

                <CardContent className="mt-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    {/* Passport Photo */}
                    <div id="field-photo" tabIndex={-1} className="outline-none">
                      <label className="block text-sm font-semibold text-ink mb-1">
                        Passport-Size Photograph <span className="text-status-error">*</span>
                      </label>
                      <p className="text-2xs text-ink-light mb-2">
                        JPG/JPEG/PNG, maximum 200 KB
                      </p>

                      {photo ? (
                        <div className="flex items-center gap-3 p-3 rounded-lg bg-surface border border-brand/30 shadow-xs">
                          <img
                            src={photo.previewUrl}
                            alt="Passport preview"
                            className="w-16 h-20 object-cover rounded border border-border-subtle bg-slate-100 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-ink truncate">{photo.name}</p>
                            <p className="text-3xs text-ink-muted">{(photo.size / 1024).toFixed(1)} KB</p>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                if (photo.previewUrl) URL.revokeObjectURL(photo.previewUrl);
                                setPhoto(null);
                              }}
                              className="text-status-error hover:bg-status-error-soft text-2xs p-0 mt-1 h-auto"
                            >
                              Remove Photo
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <label className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-border rounded-lg bg-surface hover:bg-surface-muted cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-brand">
                          <Upload className="w-6 h-6 text-brand mb-1.5" aria-hidden="true" />
                          <span className="text-xs font-semibold text-brand">Choose Passport Photo</span>
                          <span className="text-3xs text-ink-light mt-0.5">JPG, JPEG, PNG</span>
                          <input
                            type="file"
                            accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                            onChange={(e) => handleImageUpload(e, 'photo')}
                            className="sr-only"
                            aria-describedby={errors.photo ? 'photo-error' : undefined}
                          />
                        </label>
                      )}
                      {errors.photo && (
                        <p id="photo-error" className="text-xs text-status-error mt-1.5" role="alert">
                          {errors.photo}
                        </p>
                      )}
                    </div>

                    {/* Candidate Signature */}
                    <div id="field-signature" tabIndex={-1} className="outline-none">
                      <label className="block text-sm font-semibold text-ink mb-1">
                        Candidate Signature <span className="text-status-error">*</span>
                      </label>
                      <p className="text-2xs text-ink-light mb-2">
                        JPG/JPEG/PNG on white background, max 200 KB
                      </p>

                      {signature ? (
                        <div className="flex items-center gap-3 p-3 rounded-lg bg-surface border border-brand/30 shadow-xs">
                          <img
                            src={signature.previewUrl}
                            alt="Signature preview"
                            className="w-24 h-14 object-contain rounded border border-border-subtle bg-white shrink-0 p-1"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-ink truncate">{signature.name}</p>
                            <p className="text-3xs text-ink-muted">{(signature.size / 1024).toFixed(1)} KB</p>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                if (signature.previewUrl) URL.revokeObjectURL(signature.previewUrl);
                                setSignature(null);
                              }}
                              className="text-status-error hover:bg-status-error-soft text-2xs p-0 mt-1 h-auto"
                            >
                              Remove Signature
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <label className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-border rounded-lg bg-surface hover:bg-surface-muted cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-brand">
                          <Upload className="w-6 h-6 text-brand mb-1.5" aria-hidden="true" />
                          <span className="text-xs font-semibold text-brand">Choose Signature Scan</span>
                          <span className="text-3xs text-ink-light mt-0.5">JPG, JPEG, PNG</span>
                          <input
                            type="file"
                            accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                            onChange={(e) => handleImageUpload(e, 'signature')}
                            className="sr-only"
                            aria-describedby={errors.signature ? 'signature-error' : undefined}
                          />
                        </label>
                      )}
                      {errors.signature && (
                        <p id="signature-error" className="text-xs text-status-error mt-1.5" role="alert">
                          {errors.signature}
                        </p>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* SECTION 7: DECLARATION & SUBMISSION */}
              <Card variant="default" padding="lg" className="border-t-4 border-t-accent shadow-card">
                <CardHeader>
                  <Badge variant="accent" size="sm" className="mb-1">
                    Section 7 of 7
                  </Badge>
                  <CardTitle className="text-xl sm:text-2xl">
                    Declaration & Final Consent
                  </CardTitle>
                </CardHeader>

                <CardContent className="mt-4 space-y-6">
                  {/* Declaration Checkbox */}
                  <div id="field-consent" tabIndex={-1} className="outline-none">
                    <label className="flex items-start gap-3 p-4 rounded-xl bg-surface-light border border-border-subtle cursor-pointer hover:border-brand/50 transition-colors">
                      <input
                        type="checkbox"
                        id="consent"
                        name="consent"
                        checked={formData.consent}
                        onChange={handleInputChange}
                        className="w-5 h-5 mt-0.5 rounded text-brand focus-ring shrink-0"
                        aria-describedby={errors.consent ? 'consent-error' : undefined}
                      />
                      <span className="text-xs sm:text-sm font-medium text-ink leading-relaxed">
                        I confirm that the details are correct and I agree to the college using them for admission processing.
                        <span className="text-status-error ml-1">*</span>
                      </span>
                    </label>
                    {errors.consent && (
                      <p id="consent-error" className="text-xs text-status-error mt-1.5" role="alert">
                        {errors.consent}
                      </p>
                    )}
                  </div>

                  {/* Submit Action Button */}
                  <div className="pt-2">
                    <Button
                      type="submit"
                      variant="accent"
                      size="lg"
                      disabled={isSubmitting || (!isAdmissionOpen && isAdmin)}
                      className="w-full sm:w-auto min-w-[240px] shadow-lg text-base"
                      rightIcon={
                        isSubmitting ? undefined : <ArrowRight className="w-5 h-5" aria-hidden="true" />
                      }
                    >
                      {isSubmitting
                        ? uploadProgressText || 'Uploading documents...'
                        : !isAdmissionOpen && isAdmin
                        ? 'Submission Disabled (Admin Preview)'
                        : 'Submit Admission Application'}
                    </Button>
                    {!isAdmissionOpen && isAdmin && (
                      <p className="text-xs text-amber-700 font-medium mt-2">
                        Submission is disabled in admin preview mode because applications are closed for students.
                      </p>
                    )}
                  </div>

                  {/* Privacy Notice under submit button */}
                  <div className="pt-4 border-t border-border-subtle/80 flex items-start gap-2.5 text-xs text-ink-muted">
                    <ShieldCheck className="w-4 h-4 text-brand shrink-0 mt-0.5" aria-hidden="true" />
                    <p className="leading-relaxed">
                      <strong>Privacy Notice:</strong> Your personal and academic data is collected solely for the admission selection and verification process at C.N.S. Paramedical and Nursing College in accordance with college privacy and regulatory guidelines. We never sell or share your information with third-party advertisers. Form data is transmitted securely to our encrypted admissions repository.
                    </p>
                  </div>
                </CardContent>
              </Card>
            </form>
          )}
        </div>
      </Section>
    </div>
  );
};
