import { z } from 'zod';
import {
  AFFECTED_SCOPES,
  ALLOWED_IMAGE_MIME_TYPES,
  CATEGORIES,
  DEPARTMENTS,
  FIELD_LIMITS,
  ISSUE_STATUSES,
  URGENCY_LEVELS,
} from '../config/constants.ts';

export const ExistingIssueSummarySchema = z.object({
  id: z.string().min(3).max(FIELD_LIMITS.idMax).regex(/^[a-zA-Z0-9_-]+$/),
  title: z.string().min(1).max(FIELD_LIMITS.titleMax),
  description: z.string().max(FIELD_LIMITS.descriptionMax).optional().default(''),
  location: z.string().min(1).max(FIELD_LIMITS.locationMax),
  category: z.enum(CATEGORIES),
  status: z.enum(ISSUE_STATUSES),
});

export const AnalyzeIssueRequestSchema = z.object({
  title: z
    .string()
    .trim()
    .min(FIELD_LIMITS.titleMin, `Title must be at least ${FIELD_LIMITS.titleMin} characters.`)
    .max(FIELD_LIMITS.titleMax, `Title cannot exceed ${FIELD_LIMITS.titleMax} characters.`),
  description: z
    .string()
    .trim()
    .min(
      FIELD_LIMITS.descriptionMin,
      `Description must be at least ${FIELD_LIMITS.descriptionMin} characters.`
    )
    .max(
      FIELD_LIMITS.descriptionMax,
      `Description cannot exceed ${FIELD_LIMITS.descriptionMax} characters.`
    ),
  location: z
    .string()
    .trim()
    .min(FIELD_LIMITS.locationMin, 'Please specify a campus building or location.')
    .max(FIELD_LIMITS.locationMax),
  category: z.enum(CATEGORIES),
  urgency: z.enum(URGENCY_LEVELS),
  affectedScope: z.enum(AFFECTED_SCOPES).default('Classroom / Lab'),
  existingIssues: z.array(ExistingIssueSummarySchema).max(100).optional().default([]),
  imageAttachment: z
    .object({
      fileName: z.string().trim().min(1).max(160),
      mimeType: z.enum(ALLOWED_IMAGE_MIME_TYPES),
      base64Data: z
        .string()
        .min(16)
        .max(2_900_000, 'Attached image exceeds 2 MB decoded size limit.')
        .regex(/^[A-Za-z0-9+/=]+$/, 'Invalid base64 image payload.'),
    })
    .optional(),
});

export const ValidateTransitionRequestSchema = z.object({
  currentStatus: z.enum(ISSUE_STATUSES),
  nextStatus: z.enum(ISSUE_STATUSES),
  assignedDepartment: z.enum(DEPARTMENTS),
  resolutionNotes: z.string().trim().max(FIELD_LIMITS.resolutionNotesMax).optional().default(''),
  duplicateReviewStatus: z
    .enum(['none', 'pending_review', 'confirmed_unique', 'linked_duplicate'])
    .optional(),
  linkedDuplicateId: z
    .string()
    .regex(/^[a-zA-Z0-9_-]+$/)
    .max(FIELD_LIMITS.idMax)
    .optional(),
});

export const AssistantIssueSnapshotSchema = z.object({
  id: z.string().max(FIELD_LIMITS.idMax),
  title: z.string().max(FIELD_LIMITS.titleMax),
  location: z.string().max(FIELD_LIMITS.locationMax),
  category: z.enum(CATEGORIES),
  priority: z.enum(URGENCY_LEVELS),
  priorityScore: z.number().min(0).max(100),
  status: z.enum(ISSUE_STATUSES),
  assignedDepartment: z.enum(DEPARTMENTS),
  dataOrigin: z.enum(['user', 'sample']),
  createdAt: z.string().max(64),
  resolvedAt: z.string().max(64).optional(),
});

export const AssistantQueryRequestSchema = z.object({
  question: z
    .string()
    .trim()
    .min(3, 'Please enter a question of at least 3 characters.')
    .max(500, 'Question cannot exceed 500 characters.'),
  issues: z.array(AssistantIssueSnapshotSchema).max(150),
});

export type AnalyzeIssueInput = z.infer<typeof AnalyzeIssueRequestSchema>;
export type ValidateTransitionInput = z.infer<typeof ValidateTransitionRequestSchema>;
export type AssistantQueryInput = z.infer<typeof AssistantQueryRequestSchema>;
