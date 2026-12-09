import { z } from "zod";
const source = z.object({ title: z.string().max(1000),url:z.string().url().max(4000).refine(url=>/^https?:\/\//i.test(url)),snippet:z.string().max(6000),pictures:z.array(z.object({url:z.string().max(4000),description:z.string().max(1000)})).max(12).optional() });
export const ResearchCheckpoint = z.object({
  version:z.literal(1), next:z.enum(["retrieve","assess","finalize"]), query:z.string().max(380),
  queries:z.array(z.string().max(400)).max(2),searches:z.number().int().min(0).max(2),sources:z.array(source).max(8),
  outcome:z.enum(["assessed","not_assessed","insufficient","unavailable"]),gaps:z.array(z.string().max(500)).max(8),
});
export type ResearchCheckpointType = z.infer<typeof ResearchCheckpoint>;
/** Never run a persisted checkpoint that silently resets the spent lookup budget. */
export function parseResearchCheckpoint(raw:unknown):ResearchCheckpointType {
  const checkpoint=ResearchCheckpoint.parse(raw);
  if(checkpoint.queries.length!==checkpoint.searches || new Set(checkpoint.queries).size!==checkpoint.queries.length) throw new Error("Invalid persisted research budget");
  return checkpoint;
}