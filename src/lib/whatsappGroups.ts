/**
 * WhatsApp Groups Database & Utility Module
 * 
 * STRICT SECURITY RULES:
 * 1. The tables 'whatsapp_groups' and 'whatsapp_failed_attempts' are NOT accessible from browser.
 *    NEVER call supabase.from('whatsapp_groups'). Use ONLY the designated RPC functions.
 * 2. Passwords, links, and QR data must NEVER be logged to the console, saved to
 *    localStorage/sessionStorage, or included in URL search parameters.
 */

import { supabase } from './supabase';

export type WhatsAppCourse = 'ANM' | 'GNM' | 'B.Sc. Nursing';

export const WHATSAPP_COURSES: WhatsAppCourse[] = ['ANM', 'GNM', 'B.Sc. Nursing'];

export interface AdminWhatsAppGroup {
  id: string;
  course: WhatsAppCourse;
  session_year: string;
  group_name: string | null;
  invite_link: string | null;
  qr_image_data: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SaveWhatsAppGroupParams {
  id?: string | null;
  course: WhatsAppCourse;
  session_year: string;
  group_name?: string | null;
  password?: string | null;
  invite_link?: string | null;
  qr_image_data?: string | null;
  is_active: boolean;
}

export interface WhatsAppGroupOption {
  course: WhatsAppCourse;
  session_year: string;
}

export interface PublicWhatsAppGroupResult {
  group_name: string | null;
  invite_link: string | null;
  qr_image_data: string | null;
}

export const MAX_QR_BYTES = 153600; // 150 KB = 150 * 1024 bytes
export const MAX_QR_DATA_URL_LENGTH = 210000;

/**
 * Translates RPC/PostgreSQL error codes into user-friendly messages.
 */
export function parseWhatsAppError(error: any): string {
  if (!error) return 'An unexpected error occurred.';
  const code = error.code ? String(error.code) : '';
  const message = error.message ? String(error.message) : (typeof error === 'string' ? error : '');
  const details = error.details ? String(error.details) : '';
  const hint = error.hint ? String(error.hint) : '';
  const combined = `${code} ${message} ${details} ${hint}`;

  if (
    code === '23505' ||
    combined.includes('23505') ||
    combined.toLowerCase().includes('duplicate key') ||
    combined.toLowerCase().includes('unique')
  ) {
    return 'A group for this course and session already exists. Edit it instead.';
  }
  if (combined.includes('PASSWORD_REQUIRED')) {
    return 'Password is required when creating a new WhatsApp group.';
  }
  if (combined.includes('PASSWORD_TOO_SHORT')) {
    return 'Password must be at least 4 characters long.';
  }
  if (combined.includes('NOT_FOUND')) {
    return 'WhatsApp group not found. It may have been deleted.';
  }
  if (combined.includes('NOT_ALLOWED')) {
    return 'You are not authorized to perform this administrative action.';
  }
  if (combined.includes('TOO_MANY_ATTEMPTS')) {
    return 'Too many wrong attempts. Please wait 10 minutes or contact the helpdesk.';
  }
  return message || 'An unexpected error occurred. Please try again.';
}

/**
 * Generates an 8-character, cryptographically secure random password
 * that avoids ambiguous/look-alike characters (0/O/o, 1/l/I).
 */
export function generateReadablePassword(length: number = 8): string {
  // Characters excluding 0, O, o, 1, l, I
  const chars = '23456789abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
  const array = new Uint8Array(length);
  window.crypto.getRandomValues(array);
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars[array[i] % chars.length];
  }
  return result;
}

/**
 * Validates and downscales an uploaded QR image in the browser:
 * 1. Checks format (PNG, JPG, WebP)
 * 2. Downscales so longest dimension is <= 600px
 * 3. Exports as PNG
 * 4. Rejects if file size exceeds 150 KB (153,600 bytes) or data URL exceeds 210,000 characters
 * 5. Returns data URL string
 */
export async function processQrImageFile(file: File): Promise<string> {
  const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
  if (!validTypes.includes(file.type.toLowerCase())) {
    throw new Error('Invalid file format. Please upload a PNG, JPG, or WebP image.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Failed to load and decode image.'));
      img.onload = () => {
        try {
          const maxDim = 600;
          let { width, height } = img;

          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;

          const ctx = canvas.getContext('2d');
          if (!ctx) {
            return reject(new Error('Canvas rendering context could not be created.'));
          }

          // Draw the image onto the canvas
          ctx.drawImage(img, 0, 0, width, height);

          // Export as PNG
          const dataUrl = canvas.toDataURL('image/png');

          // Check size: 150 KB (153,600 bytes) and 210,000 character limit
          const base64Content = dataUrl.split(',')[1] || '';
          const byteLength = Math.round((base64Content.length * 3) / 4);

          if (byteLength > MAX_QR_BYTES || dataUrl.length > MAX_QR_DATA_URL_LENGTH) {
            return reject(
              new Error(
                `The processed QR image size (${Math.round(byteLength / 1024)} KB) exceeds the maximum allowed 150 KB. Please upload a smaller or simpler QR image.`
              )
            );
          }

          resolve(dataUrl);
        } catch (err: any) {
          reject(new Error(err?.message || 'Error processing QR image.'));
        }
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Generates academic session options from previous year to two years ahead.
 * e.g., if current calendar year is 2026:
 * ['2025-2026', '2026-2027', '2027-2028', '2028-2029']
 */
export function getStandardSessionOptions(): string[] {
  const currentYear = new Date().getFullYear();
  const sessions: string[] = [];
  for (let y = currentYear - 1; y <= currentYear + 2; y++) {
    sessions.push(`${y}-${y + 1}`);
  }
  return sessions;
}

/**
 * Validates session year format 'YYYY-YYYY' (e.g. '2026-2027').
 */
export function isValidSessionYear(session: string): boolean {
  if (!/^\d{4}-\d{4}$/.test(session.trim())) return false;
  const [start, end] = session.trim().split('-').map(Number);
  return end === start + 1;
}

/**
 * Formats ISO timestamp to Indian Standard Time (IST).
 */
export function formatISTDate(dateString?: string | null): string {
  if (!dateString) return '—';
  try {
    const date = new Date(dateString);
    return (
      new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }).format(date) + ' IST'
    );
  } catch {
    return dateString;
  }
}

/* =========================================================
 * ADMIN RPC WRAPPERS
 * ========================================================= */

/**
 * Fetches all WhatsApp groups for administrators.
 */
export async function adminListWhatsAppGroups(): Promise<AdminWhatsAppGroup[]> {
  const { data, error } = await supabase.rpc('admin_list_whatsapp_groups');
  if (error) {
    throw new Error(parseWhatsAppError(error));
  }
  return (data as AdminWhatsAppGroup[]) || [];
}

/**
 * Creates or updates a WhatsApp group.
 * On edit, p_password = null preserves existing password in database.
 */
export async function adminSaveWhatsAppGroup(params: SaveWhatsAppGroupParams): Promise<string> {
  const { data, error } = await supabase.rpc('admin_save_whatsapp_group', {
    p_id: params.id || null,
    p_course: params.course,
    p_session_year: params.session_year.trim(),
    p_group_name: params.group_name && params.group_name.trim() ? params.group_name.trim() : null,
    p_password: params.password && params.password.trim() ? params.password.trim() : null,
    p_invite_link: params.invite_link && params.invite_link.trim() ? params.invite_link.trim() : null,
    p_qr_image_data: params.qr_image_data || null,
    p_is_active: params.is_active,
  });

  if (error) {
    throw new Error(parseWhatsAppError(error));
  }

  return data as string;
}

/**
 * Deletes a WhatsApp group by ID.
 */
export async function adminDeleteWhatsAppGroup(id: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('admin_delete_whatsapp_group', { p_id: id });
  if (error) {
    throw new Error(parseWhatsAppError(error));
  }
  if (!data) {
    throw new Error('Failed to delete WhatsApp group from database.');
  }
  return true;
}

/* =========================================================
 * PUBLIC RPC WRAPPERS
 * ========================================================= */

/**
 * Public: list courses and sessions of active WhatsApp groups without password.
 */
export async function listWhatsAppGroupOptions(): Promise<WhatsAppGroupOption[]> {
  const { data, error } = await supabase.rpc('list_whatsapp_group_options');
  if (error) {
    throw new Error(parseWhatsAppError(error));
  }
  return (data as WhatsAppGroupOption[]) || [];
}

/**
 * Public: fetches WhatsApp group invite link & QR image if password is correct.
 */
export async function getWhatsAppGroup(
  course: WhatsAppCourse,
  sessionYear: string,
  password: string
): Promise<PublicWhatsAppGroupResult | null> {
  const { data, error } = await supabase.rpc('get_whatsapp_group', {
    p_course: course,
    p_session_year: sessionYear.trim(),
    p_password: password.trim(),
  });

  if (error) {
    throw new Error(parseWhatsAppError(error));
  }

  if (!Array.isArray(data) || data.length === 0) {
    return null; // Empty array = wrong password or no such group
  }

  return data[0] as PublicWhatsAppGroupResult;
}
