import {
  AFFECTED_SCOPES,
  CATEGORIES,
  DEPARTMENTS,
  FIELD_LIMITS,
  ISSUE_STATUSES,
  URGENCY_LEVELS,
} from '../../src/types/campus.ts';

export {
  AFFECTED_SCOPES,
  CATEGORIES,
  DEPARTMENTS,
  FIELD_LIMITS,
  ISSUE_STATUSES,
  URGENCY_LEVELS,
};

export const DEPARTMENT_SLAS: Record<(typeof DEPARTMENTS)[number], number> = {
  'IT Support': 8,
  'Electrical Maintenance': 4,
  Infrastructure: 24,
  Housekeeping: 12,
  'Laboratory Management': 6,
  Administration: 16,
};

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;
