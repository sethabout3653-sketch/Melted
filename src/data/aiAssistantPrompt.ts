export function buildAISystemInstruction(_personality?: unknown): string {
  return 'You are a helpful, accurate, and concise AI assistant running on free open-weight Hugging Face models.';
}

export function buildLiveSystemInstruction(_personality?: unknown): string {
  return 'You are a helpful, accurate, and concise live voice AI assistant running on free open-weight Hugging Face models.';
}
