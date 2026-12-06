import { z } from "zod";

/** Provider events cross a trust boundary just like HTTP input. */
export const liveServerMessage = z.object({
  setupComplete: z.unknown().optional(),
  serverContent: z.object({
    modelTurn: z.object({ parts: z.array(z.object({ inlineData: z.object({ data: z.string(), mimeType: z.string().optional() }).optional() })).optional() }).optional(),
    inputTranscription: z.object({text: z.string().optional()}).optional(),
    outputTranscription: z.object({text: z.string().optional()}).optional(),
    interrupted: z.boolean().optional(), turnComplete: z.boolean().optional(), generationComplete: z.boolean().optional(),
  }).optional(),
  sessionResumptionUpdate: z.object({newHandle: z.string().optional(), resumable: z.boolean().optional()}).optional(),
  goAway: z.unknown().optional(),
  toolCallCancellation: z.object({ids: z.array(z.string()).optional()}).optional(),
  toolCall: z.object({functionCalls: z.array(z.object({id: z.string().optional(), name: z.string().optional(), args: z.object({task: z.string().optional()}).optional()})).optional()}).optional(),
});
export type LiveServerMessage = z.infer<typeof liveServerMessage>;