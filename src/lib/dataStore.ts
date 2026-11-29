/**
 * Centralized Supabase Database Store for C.N.S. Paramedical and Nursing College
 * 
 * STRICT ARCHITECTURAL RULES:
 * 1. Zero mock data, demo mode, localStorage, or sessionStorage fallbacks.
 * 2. All data comes exclusively from and writes exclusively to Supabase.
 * 3. Every mutation checks for errors and confirms affected rows via .select().
 * 4. UI state is updated strictly after the database confirms.
 */

import { supabase } from './supabase';

export interface StaffItem {
  id: string;
  name: string;
  designation: string;
  department: string;
  qualification: string;
  photo_url?: string | null;
  display_order: number;
  created_at?: string;
}

export interface NoticeItem {
  id: string;
  title: string;
  description: string;
  category: string;
  link_url?: string | null;
  published_at: string;
  expires_at?: string | null;
  is_active: boolean;
  image_path?: string | null;
  attachment_path?: string | null;
  attachment_name?: string | null;
}

export interface ImportantLinkItem {
  id: string;
  title: string;
  url: string;
  description?: string | null;
  category: string;
  display_order: number;
  is_active: boolean;
  created_at?: string;
}

export type SyllabusCourse = 'ANM' | 'GNM' | 'B.Sc. Nursing';

export interface SyllabusItem {
  id: string;
  course: SyllabusCourse;
  title: string;
  year_label?: string | null;
  file_path: string;
  file_name: string;
  display_order: number;
  created_at?: string;
}

/* =========================================================
 * STAFF DATABASE OPERATIONS
 * ========================================================= */

export async function fetchStaff(): Promise<StaffItem[]> {
  const { data, error } = await supabase
    .from('staff')
    .select('*')
    .order('display_order', { ascending: true });

  if (error) {
    throw new Error(`Database error fetching staff directory: ${error.message}`);
  }

  return data || [];
}

export async function saveStaff(
  payload: Omit<StaffItem, 'id' | 'created_at'>,
  editingId?: string
): Promise<StaffItem> {
  if (editingId) {
    const { data, error } = await supabase
      .from('staff')
      .update(payload)
      .eq('id', editingId)
      .select();

    if (error) {
      throw new Error(`Failed to update staff record in database: ${error.message}`);
    }

    if (!data || data.length === 0) {
      throw new Error('Database update rejected: No staff row was modified. Verify permissions.');
    }

    window.dispatchEvent(new CustomEvent('cns_staff_changed'));
    return data[0];
  } else {
    const { data, error } = await supabase
      .from('staff')
      .insert([payload])
      .select();

    if (error) {
      throw new Error(`Failed to create staff record in database: ${error.message}`);
    }

    if (!data || data.length === 0) {
      throw new Error('Database insert rejected: No staff row was created. Verify permissions.');
    }

    window.dispatchEvent(new CustomEvent('cns_staff_changed'));
    return data[0];
  }
}

export async function deleteStaff(id: string, photoUrl?: string | null): Promise<void> {
  // Delete photo from staff-photos storage if stored there
  if (photoUrl && photoUrl.includes('staff-photos')) {
    const parts = photoUrl.split('/staff-photos/');
    if (parts.length > 1) {
      const fileName = parts[1].split('?')[0];
      try {
        await supabase.storage.from('staff-photos').remove([fileName]);
      } catch (storageErr) {
        console.warn('Storage purge warning:', storageErr);
      }
    }
  }

  const { data, error } = await supabase
    .from('staff')
    .delete()
    .eq('id', id)
    .select();

  if (error) {
    throw new Error(`Failed to delete staff member from database: ${error.message}`);
  }

  if (!data || data.length === 0) {
    throw new Error('Database delete rejected: Staff record was not found or could not be removed.');
  }

  window.dispatchEvent(new CustomEvent('cns_staff_changed'));
}

export function subscribeStaffChange(callback: () => void): () => void {
  const handler = () => callback();
  window.addEventListener('cns_staff_changed', handler);
  return () => {
    window.removeEventListener('cns_staff_changed', handler);
  };
}

/* =========================================================
 * NOTICES DATABASE OPERATIONS
 * ========================================================= */

export async function fetchNotices(activeOnly = false): Promise<NoticeItem[]> {
  let query = supabase
    .from('notices')
    .select('*')
    .order('published_at', { ascending: false });

  if (activeOnly) {
    query = query
      .eq('is_active', true)
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Database error fetching notices: ${error.message}`);
  }

  return data || [];
}

export async function saveNotice(
  payload: (Omit<NoticeItem, 'id'> & { id?: string }) | NoticeItem,
  editingId?: string
): Promise<NoticeItem> {
  if (editingId) {
    const { id: _ignoredId, ...updatePayload } = payload as any;
    const { data, error } = await supabase
      .from('notices')
      .update(updatePayload)
      .eq('id', editingId)
      .select();

    if (error) {
      throw new Error(`Failed to update notice in database: ${error.message}`);
    }

    if (!data || data.length === 0) {
      throw new Error('Database update rejected: No notice row was modified. Verify permissions.');
    }

    window.dispatchEvent(new CustomEvent('cns_notices_changed'));
    return data[0];
  } else {
    const { data, error } = await supabase
      .from('notices')
      .insert([payload])
      .select();

    if (error) {
      throw new Error(`Failed to publish notice in database: ${error.message}`);
    }

    if (!data || data.length === 0) {
      throw new Error('Database insert rejected: No notice row was created. Verify permissions.');
    }

    window.dispatchEvent(new CustomEvent('cns_notices_changed'));
    return data[0];
  }
}

export async function toggleNoticeActive(id: string, currentStatus: boolean): Promise<NoticeItem> {
  const { data, error } = await supabase
    .from('notices')
    .update({ is_active: !currentStatus })
    .eq('id', id)
    .select();

  if (error) {
    throw new Error(`Failed to toggle notice status in database: ${error.message}`);
  }

  if (!data || data.length === 0) {
    throw new Error('Database toggle rejected: No notice row was updated. Verify permissions.');
  }

  window.dispatchEvent(new CustomEvent('cns_notices_changed'));
  return data[0];
}

export async function deleteNotice(id: string, filesToRemove?: (string | null | undefined)[]): Promise<void> {
  // Purge files from public bucket notice-files first
  const paths = (filesToRemove || []).filter(Boolean) as string[];
  if (paths.length > 0) {
    try {
      const { error: storageErr } = await supabase.storage
        .from('notice-files')
        .remove(paths);
      if (storageErr) {
        console.warn('Notice storage files cleanup warning:', storageErr);
      }
    } catch (e) {
      console.warn('Storage purge exception:', e);
    }
  }

  const { data, error } = await supabase
    .from('notices')
    .delete()
    .eq('id', id)
    .select();

  if (error) {
    throw new Error(`Failed to delete notice from database: ${error.message}`);
  }

  if (!data || data.length === 0) {
    throw new Error('Database delete rejected: Notice record was not found or could not be removed.');
  }

  window.dispatchEvent(new CustomEvent('cns_notices_changed'));
}

export function getNoticePublicUrl(path: string): string {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  const { data } = supabase.storage.from('notice-files').getPublicUrl(path);
  return data.publicUrl;
}

export function subscribeNoticesChange(callback: () => void): () => void {
  const handler = () => callback();
  window.addEventListener('cns_notices_changed', handler);
  return () => {
    window.removeEventListener('cns_notices_changed', handler);
  };
}

/* =========================================================
 * IMPORTANT LINKS DATABASE OPERATIONS
 * ========================================================= */

export async function fetchImportantLinks(activeOnly = false): Promise<ImportantLinkItem[]> {
  let query = supabase
    .from('important_links')
    .select('*')
    .order('display_order', { ascending: true })
    .order('title', { ascending: true });

  if (activeOnly) {
    query = query.eq('is_active', true);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Database error fetching important links: ${error.message}`);
  }

  return data || [];
}

export async function saveImportantLink(
  payload: Omit<ImportantLinkItem, 'id' | 'created_at'>,
  editingId?: string
): Promise<ImportantLinkItem> {
  if (editingId) {
    const { data, error } = await supabase
      .from('important_links')
      .update(payload)
      .eq('id', editingId)
      .select();

    if (error) {
      throw new Error(`Failed to update link in database: ${error.message}`);
    }

    if (!data || data.length === 0) {
      throw new Error('Database update rejected: No link row was modified. Verify permissions.');
    }

    window.dispatchEvent(new CustomEvent('cns_links_changed'));
    return data[0];
  } else {
    const { data, error } = await supabase
      .from('important_links')
      .insert([payload])
      .select();

    if (error) {
      throw new Error(`Failed to create link in database: ${error.message}`);
    }

    if (!data || data.length === 0) {
      throw new Error('Database insert rejected: No link row was created. Verify permissions.');
    }

    window.dispatchEvent(new CustomEvent('cns_links_changed'));
    return data[0];
  }
}

export async function toggleImportantLinkActive(id: string, currentStatus: boolean): Promise<ImportantLinkItem> {
  const { data, error } = await supabase
    .from('important_links')
    .update({ is_active: !currentStatus })
    .eq('id', id)
    .select();

  if (error) {
    throw new Error(`Failed to toggle link status in database: ${error.message}`);
  }

  if (!data || data.length === 0) {
    throw new Error('Database toggle rejected: No link row was updated. Verify permissions.');
  }

  window.dispatchEvent(new CustomEvent('cns_links_changed'));
  return data[0];
}

export async function deleteImportantLink(id: string): Promise<void> {
  const { data, error } = await supabase
    .from('important_links')
    .delete()
    .eq('id', id)
    .select();

  if (error) {
    throw new Error(`Failed to delete link from database: ${error.message}`);
  }

  if (!data || data.length === 0) {
    throw new Error('Database delete rejected: Link record was not found or could not be removed.');
  }

  window.dispatchEvent(new CustomEvent('cns_links_changed'));
}

export function subscribeImportantLinksChange(callback: () => void): () => void {
  const handler = () => callback();
  window.addEventListener('cns_links_changed', handler);
  return () => {
    window.removeEventListener('cns_links_changed', handler);
  };
}

/* =========================================================
 * SYLLABUS DATABASE OPERATIONS
 * ========================================================= */

export async function fetchSyllabus(course?: SyllabusCourse): Promise<SyllabusItem[]> {
  let query = supabase
    .from('syllabus')
    .select('*')
    .order('display_order', { ascending: true })
    .order('title', { ascending: true });

  if (course) {
    query = query.eq('course', course);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Database error fetching syllabus: ${error.message}`);
  }

  return data || [];
}

export async function saveSyllabus(
  payload: Omit<SyllabusItem, 'id' | 'created_at'>,
  editingId?: string
): Promise<SyllabusItem> {
  if (editingId) {
    const { data, error } = await supabase
      .from('syllabus')
      .update(payload)
      .eq('id', editingId)
      .select();

    if (error) {
      throw new Error(`Failed to update syllabus in database: ${error.message}`);
    }

    if (!data || data.length === 0) {
      throw new Error('Database update rejected: No syllabus row was modified. Verify permissions.');
    }

    window.dispatchEvent(new CustomEvent('cns_syllabus_changed'));
    return data[0];
  } else {
    const { data, error } = await supabase
      .from('syllabus')
      .insert([payload])
      .select();

    if (error) {
      throw new Error(`Failed to insert syllabus record in database: ${error.message}`);
    }

    if (!data || data.length === 0) {
      throw new Error('Database insert rejected: No syllabus row was created. Verify permissions.');
    }

    window.dispatchEvent(new CustomEvent('cns_syllabus_changed'));
    return data[0];
  }
}

export async function deleteSyllabus(id: string, filePath?: string): Promise<void> {
  // 1. Remove storage file first from public bucket syllabus-files
  if (filePath) {
    const { error: storageErr } = await supabase.storage
      .from('syllabus-files')
      .remove([filePath]);

    if (storageErr) {
      console.warn('Syllabus storage file removal warning:', storageErr);
    }
  }

  // 2. Delete database row
  const { data, error } = await supabase
    .from('syllabus')
    .delete()
    .eq('id', id)
    .select();

  if (error) {
    throw new Error(`Failed to delete syllabus from database: ${error.message}`);
  }

  if (!data || data.length === 0) {
    throw new Error('Database delete rejected: Syllabus record was not found or could not be removed.');
  }

  window.dispatchEvent(new CustomEvent('cns_syllabus_changed'));
}

export function getSyllabusPublicUrl(path: string): string {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  const { data } = supabase.storage.from('syllabus-files').getPublicUrl(path);
  return data.publicUrl;
}

export function subscribeSyllabusChange(callback: () => void): () => void {
  const handler = () => callback();
  window.addEventListener('cns_syllabus_changed', handler);
  return () => {
    window.removeEventListener('cns_syllabus_changed', handler);
  };
}

/* =========================================================
 * ADMISSION SETTINGS & IST DATE HELPERS
 * ========================================================= */

export interface AdmissionSettings {
  id: number;
  status: 'open' | 'paused';
  opens_at?: string | null;
  closes_at?: string | null;
}

export function isoToIstInput(isoStr?: string | null): string {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return '';
  // Shift by IST offset (+5:30)
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const istDate = new Date(d.getTime() + istOffsetMs);
  return istDate.toISOString().slice(0, 16);
}

export function istInputToIso(istInputVal: string): string | null {
  if (!istInputVal) return null;
  const [datePart, timePart] = istInputVal.split('T');
  if (!datePart || !timePart) return null;
  const isoWithOffset = `${datePart}T${timePart}:00+05:30`;
  const d = new Date(isoWithOffset);
  if (isNaN(d.getTime())) return null;
  return d.toISOString();
}

export function formatIstDate(isoStr?: string | null): string {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }) + ' IST';
}

export async function checkIsAdmissionOpen(): Promise<boolean> {
  const { data, error } = await supabase.rpc('is_admission_open');
  if (error) {
    console.warn('is_admission_open RPC error:', error.message);
    return false;
  }
  return Boolean(data);
}

export async function fetchAdmissionSettings(): Promise<AdmissionSettings | null> {
  const { data, error } = await supabase
    .from('admission_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  if (error) {
    throw new Error(`Database error fetching admission settings: ${error.message}`);
  }

  return data;
}

export async function updateAdmissionSettings(
  payload: Partial<Omit<AdmissionSettings, 'id'>>
): Promise<AdmissionSettings> {
  const { data, error } = await supabase
    .from('admission_settings')
    .update(payload)
    .eq('id', 1)
    .select();

  if (error) {
    throw new Error(`Failed to update admission settings in database: ${error.message}`);
  }

  if (!data || data.length === 0) {
    throw new Error('Database update rejected: Admission settings row was not modified. Verify permissions.');
  }

  window.dispatchEvent(new CustomEvent('cns_admission_settings_changed'));
  return data[0];
}

export function subscribeAdmissionSettingsChange(callback: () => void): () => void {
  const handler = () => callback();
  window.addEventListener('cns_admission_settings_changed', handler);
  return () => {
    window.removeEventListener('cns_admission_settings_changed', handler);
  };
}

/* =========================================================
 * DYNAMIC FORMS & FIELD TYPES & DATABASE OPERATIONS
 * ========================================================= */

export type FormStatus = 'draft' | 'open' | 'paused';
export type FormFieldType = 'text' | 'textarea' | 'number' | 'date' | 'dropdown' | 'image' | 'pdf';

export interface FormItem {
  id: string;
  title: string;
  slug: string;
  description?: string | null;
  status: FormStatus;
  opens_at?: string | null;
  closes_at?: string | null;
  created_at?: string;
  response_count?: number;
}

export interface FormFieldItem {
  id: string;
  form_id?: string;
  label: string;
  help_text?: string | null;
  field_type: FormFieldType;
  required: boolean;
  options?: string[] | null;
  max_file_kb?: number | null;
  position: number;
}

export interface FormWithFields extends FormItem {
  form_fields: FormFieldItem[];
}

export interface OpenFormRpcItem {
  id: string;
  title: string;
  slug: string;
}

export interface FormResponseAnswerSnapshot {
  label: string;
  type: FormFieldType;
  value: any;
}

export interface FormResponseItem {
  id: string;
  form_id: string;
  answers: Record<string, FormResponseAnswerSnapshot>;
  status: 'new' | 'under_review' | 'approved' | 'rejected';
  admin_notes?: string | null;
  created_at?: string;
}

export function generateSlug(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function isValidSlug(slug: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}

export function computeFormState(form: {
  status: FormStatus;
  opens_at?: string | null;
  closes_at?: string | null;
}): {
  label: 'Draft' | 'Open' | 'Scheduled' | 'Paused' | 'Closed (time ended)';
  variant: 'neutral' | 'success' | 'accent' | 'warning';
} {
  if (form.status === 'draft') {
    return { label: 'Draft', variant: 'neutral' };
  }
  if (form.status === 'paused') {
    return { label: 'Paused', variant: 'warning' };
  }
  const now = Date.now();
  if (form.opens_at && new Date(form.opens_at).getTime() > now) {
    return { label: 'Scheduled', variant: 'accent' };
  }
  if (form.closes_at && new Date(form.closes_at).getTime() <= now) {
    return { label: 'Closed (time ended)', variant: 'neutral' };
  }
  return { label: 'Open', variant: 'success' };
}

export async function fetchForms(): Promise<FormItem[]> {
  const { data: forms, error } = await supabase
    .from('forms')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Database error fetching forms: ${error.message}`);
  }

  if (!forms || forms.length === 0) {
    return [];
  }

  // Fetch response counts
  const { data: responses, error: respError } = await supabase
    .from('form_responses')
    .select('form_id');

  const countMap: Record<string, number> = {};
  if (!respError && responses) {
    responses.forEach((r) => {
      countMap[r.form_id] = (countMap[r.form_id] || 0) + 1;
    });
  }

  return forms.map((f) => ({
    ...f,
    response_count: countMap[f.id] || 0,
  }));
}

export async function fetchFormWithFields(formId: string): Promise<{ form: FormWithFields; responseCount: number }> {
  const { data: formData, error: formError } = await supabase
    .from('forms')
    .select('*')
    .eq('id', formId)
    .maybeSingle();

  if (formError) {
    throw new Error(`Database error fetching form: ${formError.message}`);
  }
  if (!formData) {
    throw new Error('Form not found in database.');
  }

  const { data: fieldsData, error: fieldsError } = await supabase
    .from('form_fields')
    .select('*')
    .eq('form_id', formId)
    .order('position', { ascending: true });

  if (fieldsError) {
    throw new Error(`Database error fetching form fields: ${fieldsError.message}`);
  }

  const { count: respCount, error: countErr } = await supabase
    .from('form_responses')
    .select('*', { count: 'exact', head: true })
    .eq('form_id', formId);

  return {
    form: {
      ...formData,
      form_fields: fieldsData || [],
    },
    responseCount: countErr ? 0 : (respCount || 0),
  };
}

export async function fetchPublicFormBySlug(slug: string): Promise<FormWithFields | null> {
  const { data, error } = await supabase
    .from('forms')
    .select('*, form_fields(*)')
    .eq('slug', slug)
    .maybeSingle();

  if (error) {
    console.warn('Public form fetch error:', error.message);
    return null;
  }

  if (!data) return null;

  if (data.form_fields && Array.isArray(data.form_fields)) {
    data.form_fields.sort((a: FormFieldItem, b: FormFieldItem) => a.position - b.position);
  }

  return data as FormWithFields;
}

export async function checkSlugAvailable(slug: string, currentFormId?: string): Promise<boolean> {
  let query = supabase.from('forms').select('id').eq('slug', slug);
  if (currentFormId) {
    query = query.neq('id', currentFormId);
  }
  const { data, error } = await query.maybeSingle();
  if (error) return true;
  return !data;
}

export async function saveFormWithFields(
  formPayload: {
    title: string;
    slug: string;
    description?: string | null;
    status: FormStatus;
    opens_at?: string | null;
    closes_at?: string | null;
  },
  fieldsPayload: Array<Omit<FormFieldItem, 'id' | 'form_id'> & { id?: string }>,
  existingFormId?: string
): Promise<FormWithFields> {
  let savedFormId = existingFormId;

  if (existingFormId) {
    // 1. Update existing form
    const { data: updatedForm, error: updateError } = await supabase
      .from('forms')
      .update(formPayload)
      .eq('id', existingFormId)
      .select();

    if (updateError) {
      throw new Error(`Failed to update form: ${updateError.message}`);
    }
    if (!updatedForm || updatedForm.length === 0) {
      throw new Error('Database update rejected: No form row was modified. Verify permissions.');
    }
    savedFormId = updatedForm[0].id;
  } else {
    // 1. Insert new form
    const { data: newForm, error: insertError } = await supabase
      .from('forms')
      .insert([formPayload])
      .select();

    if (insertError) {
      throw new Error(`Failed to create form: ${insertError.message}`);
    }
    if (!newForm || newForm.length === 0) {
      throw new Error('Database insert rejected: No form row was created. Verify permissions.');
    }
    savedFormId = newForm[0].id;
  }

  // 2. Fetch existing field IDs to detect deleted fields
  const { data: existingFields } = await supabase
    .from('form_fields')
    .select('id')
    .eq('form_id', savedFormId);

  const existingFieldIds = new Set((existingFields || []).map((f) => f.id));
  const payloadFieldIds = new Set(fieldsPayload.filter((f) => f.id).map((f) => f.id as string));

  const toDelete = Array.from(existingFieldIds).filter((id) => !payloadFieldIds.has(id));
  if (toDelete.length > 0) {
    const { error: delErr } = await supabase
      .from('form_fields')
      .delete()
      .in('id', toDelete)
      .select();

    if (delErr) {
      console.warn('Field deletion warning:', delErr.message);
    }
  }

  // 3. Upsert / Insert fields
  const fieldsToSave = fieldsPayload.map((f, idx) => ({
    ...(f.id ? { id: f.id } : { id: crypto.randomUUID() }),
    form_id: savedFormId,
    label: f.label.trim(),
    help_text: f.help_text?.trim() || null,
    field_type: f.field_type,
    required: f.required,
    options: f.field_type === 'dropdown' ? (f.options || []) : null,
    max_file_kb: (f.field_type === 'image' || f.field_type === 'pdf') ? (f.max_file_kb || 2048) : null,
    position: idx + 1,
  }));

  if (fieldsToSave.length > 0) {
    const { data: savedFields, error: fieldsErr } = await supabase
      .from('form_fields')
      .upsert(fieldsToSave)
      .select();

    if (fieldsErr) {
      throw new Error(`Failed to save form fields: ${fieldsErr.message}`);
    }
    if (!savedFields || savedFields.length === 0) {
      throw new Error('Database rejected form fields saving.');
    }
  }

  window.dispatchEvent(new CustomEvent('cns_forms_changed'));

  const res = await fetchFormWithFields(savedFormId!);
  return res.form;
}

export async function toggleFormStatus(id: string, newStatus: FormStatus): Promise<FormItem> {
  const { data, error } = await supabase
    .from('forms')
    .update({ status: newStatus })
    .eq('id', id)
    .select();

  if (error) {
    throw new Error(`Failed to update form status: ${error.message}`);
  }
  if (!data || data.length === 0) {
    throw new Error('Database update rejected: No form row was modified. Verify permissions.');
  }

  window.dispatchEvent(new CustomEvent('cns_forms_changed'));
  return data[0];
}

export async function listOpenForms(): Promise<OpenFormRpcItem[]> {
  const { data, error } = await supabase.rpc('list_open_forms');
  if (error) {
    console.warn('list_open_forms RPC error:', error.message);
    return [];
  }
  return data || [];
}

export async function checkIsFormOpen(formId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('is_form_open', { p_form_id: formId });
  if (error) {
    console.warn('is_form_open RPC error:', error.message);
    return false;
  }
  return Boolean(data);
}

export async function uploadFormFieldFile(
  formId: string,
  responseId: string,
  fieldId: string,
  file: File
): Promise<string> {
  const ext = file.name.split('.').pop()?.toLowerCase() || 'bin';
  const storagePath = `${formId}/${responseId}/${fieldId}.${ext}`;

  const { error } = await supabase.storage
    .from('form-uploads')
    .upload(storagePath, file, {
      upsert: false,
      contentType: file.type || (ext === 'pdf' ? 'application/pdf' : 'image/jpeg'),
    });

  if (error) {
    throw new Error(`Storage upload error for file "${file.name}": ${error.message}`);
  }

  return storagePath;
}

export async function insertFormResponse(payload: {
  id: string;
  form_id: string;
  answers: Record<string, FormResponseAnswerSnapshot>;
  status: 'new';
}): Promise<void> {
  // Visitors upload with { upsert:false, contentType } and insert the response without .select().
  const { error } = await supabase
    .from('form_responses')
    .insert([payload]);

  if (error) {
    throw error;
  }

  window.dispatchEvent(new CustomEvent('cns_forms_changed'));
}

export function subscribeFormsChange(callback: () => void): () => void {
  const handler = () => callback();
  window.addEventListener('cns_forms_changed', handler);
  return () => {
    window.removeEventListener('cns_forms_changed', handler);
  };
}

/* =========================================================
 * FORM RESPONSES, ATTACHMENTS & DELETION OPERATIONS
 * ========================================================= */

export interface FormSidebarItem {
  id: string;
  title: string;
  slug: string;
  new_responses_count: number;
}

export async function fetchFormsForSidebar(): Promise<FormSidebarItem[]> {
  const { data: forms, error: formError } = await supabase
    .from('forms')
    .select('id, title, slug')
    .order('created_at', { ascending: false });

  if (formError || !forms) return [];

  const { data: newResponses, error: respError } = await supabase
    .from('form_responses')
    .select('form_id')
    .eq('status', 'new');

  const newCountMap: Record<string, number> = {};
  if (!respError && newResponses) {
    newResponses.forEach((r) => {
      newCountMap[r.form_id] = (newCountMap[r.form_id] || 0) + 1;
    });
  }

  return forms.map((f) => ({
    id: f.id,
    title: f.title,
    slug: f.slug,
    new_responses_count: newCountMap[f.id] || 0,
  }));
}

export async function fetchFormResponses(
  formId: string,
  options: {
    status?: string;
    search?: string;
    fromDate?: string;
    toDate?: string;
    page?: number;
    pageSize?: number;
  }
): Promise<{ responses: FormResponseItem[]; totalCount: number }> {
  const { status, search, fromDate, toDate, page = 1, pageSize = 25 } = options;

  let query = supabase
    .from('form_responses')
    .select('*')
    .eq('form_id', formId)
    .order('created_at', { ascending: false });

  if (status && status !== 'all') {
    query = query.eq('status', status);
  }

  if (fromDate) {
    const fromIso = `${fromDate}T00:00:00+05:30`;
    query = query.gte('created_at', new Date(fromIso).toISOString());
  }

  if (toDate) {
    const toIso = `${toDate}T23:59:59+05:30`;
    query = query.lte('created_at', new Date(toIso).toISOString());
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Database error fetching form responses: ${error.message}`);
  }

  let filtered = data || [];

  // Text search within answers snapshot values
  if (search && search.trim()) {
    const q = search.trim().toLowerCase();
    filtered = filtered.filter((r) => {
      if (!r.answers || typeof r.answers !== 'object') return false;
      const idMatch = `FORM-${r.id.slice(0, 8)}`.toLowerCase().includes(q);
      if (idMatch) return true;

      return Object.values(r.answers).some((ans: any) => {
        if (!ans) return false;
        const valStr = String(ans.value || '').toLowerCase();
        return valStr.includes(q);
      });
    });
  }

  const totalCount = filtered.length;
  const start = (page - 1) * pageSize;
  const paged = filtered.slice(start, start + pageSize);

  return { responses: paged, totalCount };
}

export async function updateFormResponseStatusAndNotes(
  responseId: string,
  status: 'new' | 'under_review' | 'approved' | 'rejected',
  adminNotes: string
): Promise<FormResponseItem> {
  const { data, error } = await supabase
    .from('form_responses')
    .update({
      status,
      admin_notes: adminNotes.trim() || null,
    })
    .eq('id', responseId)
    .select();

  if (error) {
    throw new Error(`Failed to update response: ${error.message}`);
  }
  if (!data || data.length === 0) {
    throw new Error('Database update rejected: No response row was modified. Verify permissions.');
  }

  window.dispatchEvent(new CustomEvent('cns_forms_changed'));
  return data[0];
}

export async function deleteFormResponse(
  responseId: string,
  filePaths: string[] = []
): Promise<void> {
  // 1. Remove files from form-uploads bucket first
  if (filePaths.length > 0) {
    const { error: storageErr } = await supabase.storage
      .from('form-uploads')
      .remove(filePaths);

    if (storageErr) {
      console.warn('Storage file cleanup warning for response:', storageErr.message);
    }
  }

  // 2. Delete row from form_responses
  const { data, error } = await supabase
    .from('form_responses')
    .delete()
    .eq('id', responseId)
    .select();

  if (error) {
    throw new Error(`Failed to delete response from database: ${error.message}`);
  }
  if (!data || data.length === 0) {
    throw new Error('Database delete rejected: Response was not found or could not be removed.');
  }

  window.dispatchEvent(new CustomEvent('cns_forms_changed'));
}

export async function deleteFormAndAllFiles(formId: string): Promise<void> {
  // Step 1: Fetch all responses of the form and collect every file path
  const { data: responses, error: respError } = await supabase
    .from('form_responses')
    .select('answers')
    .eq('form_id', formId);

  if (respError) {
    throw new Error(`Step 1 failed (fetching responses): ${respError.message}`);
  }

  const filePaths: string[] = [];
  (responses || []).forEach((r) => {
    if (r.answers && typeof r.answers === 'object') {
      Object.values(r.answers).forEach((ans: any) => {
        if (
          (ans?.type === 'image' || ans?.type === 'pdf') &&
          typeof ans?.value === 'string' &&
          ans.value.trim()
        ) {
          filePaths.push(ans.value.trim());
        }
      });
    }
  });

  // Step 2: Remove files in chunks of 100 with storage.remove; if any removal fails, stop, keep form
  if (filePaths.length > 0) {
    const chunkSize = 100;
    for (let i = 0; i < filePaths.length; i += chunkSize) {
      const chunk = filePaths.slice(i, i + chunkSize);
      const { error: removeErr } = await supabase.storage
        .from('form-uploads')
        .remove(chunk);

      if (removeErr) {
        throw new Error(
          `Step 2 failed (removing uploaded files in form-uploads): ${removeErr.message}. The form has been kept intact.`
        );
      }
    }
  }

  // Step 3: Delete the form row (responses and fields are removed automatically by DB cascade)
  const { data, error: delError } = await supabase
    .from('forms')
    .delete()
    .eq('id', formId)
    .select();

  if (delError) {
    throw new Error(`Step 3 failed (deleting form record): ${delError.message}`);
  }
  if (!data || data.length === 0) {
    throw new Error('Step 3 failed: No form row was deleted. Verify permissions.');
  }

  window.dispatchEvent(new CustomEvent('cns_forms_changed'));
}

export async function createSignedUrlForFormUpload(
  path: string,
  expiresIn = 300
): Promise<string> {
  if (!path) return '';
  const { data, error } = await supabase.storage
    .from('form-uploads')
    .createSignedUrl(path, expiresIn);

  if (error || !data?.signedUrl) {
    throw new Error(`Failed to generate signed URL: ${error?.message || 'Unknown error'}`);
  }

  return data.signedUrl;
}
