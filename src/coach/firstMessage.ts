// A message typed on the Coach home, carried to the new chat's screen, which sends it (and shows the
// coach thinking) as soon as it opens.
const queued = new Map<string, string>()

export function queueFirstMessage(conversationId: string, text: string): void {
  queued.set(conversationId, text)
}

export function takeFirstMessage(conversationId: string): string | undefined {
  const text = queued.get(conversationId)
  queued.delete(conversationId)
  return text
}
