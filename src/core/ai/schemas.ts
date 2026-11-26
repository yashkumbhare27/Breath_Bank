import { z } from 'zod';

export const TellerReplySchema = z.object({
  text: z.string().min(1),
  suggestedDraftKind: z.enum(['school_note', 'society_notice', 'ward_complaint']).optional(),
});

export const DraftLetterSchema = z.object({
  title: z.string().min(1),
  recipient: z.string().min(1),
  body: z.string().min(10),
});

export const LensFindingSchema = z.object({
  mode: z.enum(['sky', 'room', 'source']),
  headline: z.string().min(1),
  findings: z.array(
    z.object({
      label: z.string(),
      detail: z.string(),
      actionType: z.enum(['habit', 'vault', 'notice']),
    })
  ),
  advisoryNote: z.string(),
});

export type TellerReply = z.infer<typeof TellerReplySchema>;
export type DraftLetter = z.infer<typeof DraftLetterSchema>;
export type LensFinding = z.infer<typeof LensFindingSchema>;
