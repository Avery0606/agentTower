import { reactive } from 'vue'
import type { AgentPlacementTarget } from './officeFloor'

export interface AgentMessage {
  readonly id: number
  readonly text: string
  readonly sentAt: number
}

interface AgentConversation {
  readonly id: number
  readonly messages: AgentMessage[]
  draft: string
}

interface AgentInbox {
  readonly conversations: AgentConversation[]
  selectedId: number
}

export function useAgentConversations() {
  const inboxes = new Map<string, AgentInbox>()
  let nextConversationId = 0
  let nextMessageId = 0

  function emptyConversation(): AgentConversation {
    return { id: ++nextConversationId, messages: [], draft: '' }
  }

  function open(target: AgentPlacementTarget) {
    const key = target.floorId + '-' + target.slotId
    const existing = inboxes.get(key)
    if (existing) return existing

    const first = emptyConversation()
    const inbox = reactive<AgentInbox>({ conversations: [first], selectedId: first.id })
    inboxes.set(key, inbox)
    return inbox
  }

  function selected(inbox: AgentInbox) {
    return inbox.conversations.find(({ id }) => id === inbox.selectedId)
  }

  function newConversation(inbox: AgentInbox) {
    const blank = inbox.conversations.find(({ messages }) => messages.length === 0)
    if (blank) {
      inbox.selectedId = blank.id
    } else {
      const conversation = emptyConversation()
      inbox.conversations.unshift(conversation)
      inbox.selectedId = conversation.id
    }
  }

  function select(inbox: AgentInbox, id: number) {
    if (inbox.conversations.some((conversation) => conversation.id === id)) inbox.selectedId = id
  }

  function send(inbox: AgentInbox) {
    const conversation = selected(inbox)
    const text = conversation?.draft.trim()
    if (!conversation || !text) return
    conversation.messages.push({ id: ++nextMessageId, text, sentAt: Date.now() })
    conversation.draft = ''
  }

  return { open, selected, newConversation, select, send }
}

export type AgentConversationStore = ReturnType<typeof useAgentConversations>
export type AgentConversationInbox = ReturnType<AgentConversationStore['open']>
