import type { ChatArtifact } from "./chatArtifacts";
export type ArtifactRevision = { content: string; createdAt: number };
export function appendRevision(history: ArtifactRevision[], content: string, now = Date.now()): ArtifactRevision[] {
  if (history.at(-1)?.content === content) return history;
  return [...history, { content, createdAt: now }];
}
export function mergeArtifactRevisions(previous: ChatArtifact[], next: ChatArtifact[]): ChatArtifact[] {
  return next.map(artifact => {
    const old = previous.find(a => a.name === artifact.name && a.language === artifact.language);
    return { ...artifact, revisions: appendRevision(old?.revisions ?? (old ? [{ content: old.content, createdAt: Date.now() }] : []), artifact.content) };
  });
}