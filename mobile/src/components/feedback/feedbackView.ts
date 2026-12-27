/**
 * Feedback conversations as the app shows them (2026-12-17, mockups/B1-android/feedback.html): a row
 * per conversation (its first message, the latest reply under it, a dot if unread) and bubbles
 * (yours right, Opossum Split's left).
 */
type Message = { id: string; author: 'OWNER' | 'USER'; message: string; at: Date };
type Conversation = { id: string; unread: boolean; messages: Message[] };

export const conversationRows = (list: readonly Conversation[]) =>
  list.map((c) => {
    const reply = [...c.messages].reverse().find((m) => 'OWNER' === m.author);
    return {
      id: c.id,
      title: c.messages[0]?.message ?? '',
      reply: reply ? reply.message : null,
      unread: c.unread,
      at: c.messages[c.messages.length - 1]?.at ?? new Date(0),
    };
  });

export const conversationBubbles = (c: Conversation) =>
  c.messages.map((m) => ({
    id: m.id,
    side: 'USER' === m.author ? ('right' as const) : ('left' as const),
    text: m.message,
    at: m.at,
  }));
