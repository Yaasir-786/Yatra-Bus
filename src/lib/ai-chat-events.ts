/** Emitted by auth handlers so any mounted chat session clears its state. */
export const AI_CHAT_RESET_EVENT = 'ai-chat-reset';

export function resetAiChat(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(AI_CHAT_RESET_EVENT));
  }
}
