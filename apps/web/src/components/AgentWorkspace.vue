<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { OfficeAgent } from '../tower/officeFloor'
import type { AgentConversationInbox, AgentConversationStore } from '../tower/useAgentConversations'

type WorkspaceView = 'conversation' | 'history' | 'configuration'

const props = defineProps<{
  agent: OfficeAgent
  teamName: string
  floorLabel: string
  isLeader: boolean
  inbox: AgentConversationInbox
  conversations: AgentConversationStore
}>()

const emit = defineEmits<{ close: []; setLeader: [] }>()
const panel = ref<HTMLElement | null>(null)
const heading = ref<HTMLElement | null>(null)
const subheading = ref<HTMLElement | null>(null)
const scrollArea = ref<HTMLElement | null>(null)
const composer = ref<HTMLTextAreaElement | null>(null)
const leaderStatus = ref<HTMLElement | null>(null)
const view = ref<WorkspaceView>('conversation')
const activeConversation = computed(() => props.conversations.selected(props.inbox))
const history = computed(() => props.inbox.conversations.flatMap((conversation) => {
  const first = conversation.messages[0]
  const latest = conversation.messages.at(-1)
  return first && latest
    ? [{ id: conversation.id, title: first.text, sentAt: latest.sentAt, lastMessageId: latest.id }]
    : []
}).sort((a, b) => b.lastMessageId - a.lastMessageId))
const dateTime = new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
const draft = computed({
  get: () => activeConversation.value?.draft ?? '',
  set: (text: string) => {
    if (activeConversation.value) activeConversation.value.draft = text
  },
})

function show(nextView: WorkspaceView) {
  view.value = nextView
  void nextTick(() => {
    if (nextView === 'conversation') heading.value?.focus({ preventScroll: true })
    else subheading.value?.focus({ preventScroll: true })
  })
}

function createConversation() {
  props.conversations.newConversation(props.inbox)
  view.value = 'conversation'
  void nextTick(() => composer.value?.focus({ preventScroll: true }))
}

function openConversation(id: number) {
  props.conversations.select(props.inbox, id)
  show('conversation')
}

function send() {
  props.conversations.send(props.inbox)
  composer.value?.focus({ preventScroll: true })
}

function setLeader() {
  emit('setLeader')
  void nextTick(() => leaderStatus.value?.focus({ preventScroll: true }))
}

function sendWithKeyboard(event: KeyboardEvent) {
  if (event.shiftKey || event.isComposing || event.keyCode === 229) return
  event.preventDefault()
  send()
}

function adjustForKeyboard() {
  const viewport = window.visualViewport
  if (!viewport || !panel.value) return
  const bottomInset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
  const useKeyboardInset = viewport.scale === 1 && bottomInset > 60
  panel.value.style.setProperty('--workspace-keyboard-inset', (useKeyboardInset ? bottomInset : 0) + 'px')
  if (useKeyboardInset) panel.value.style.setProperty('--workspace-visible-viewport', viewport.height + 'px')
  else panel.value.style.removeProperty('--workspace-visible-viewport')
}

watch([view, () => activeConversation.value?.id, () => activeConversation.value?.messages.length], () => {
  const area = scrollArea.value
  if (area) area.scrollTop = view.value === 'conversation' ? area.scrollHeight : 0
}, { flush: 'post' })

onMounted(() => {
  heading.value?.focus({ preventScroll: true })
  if (scrollArea.value) scrollArea.value.scrollTop = scrollArea.value.scrollHeight
  window.visualViewport?.addEventListener('resize', adjustForKeyboard)
  window.visualViewport?.addEventListener('scroll', adjustForKeyboard)
  adjustForKeyboard()
})

onBeforeUnmount(() => {
  window.visualViewport?.removeEventListener('resize', adjustForKeyboard)
  window.visualViewport?.removeEventListener('scroll', adjustForKeyboard)
})
</script>

<template>
  <aside
    ref="panel"
    class="agent-workspace"
    lang="zh-CN"
    role="dialog"
    aria-labelledby="agent-workspace-title"
    @keydown.esc.stop.prevent="emit('close')"
  >
    <header class="agent-workspace-header">
      <span class="agent-avatar" aria-hidden="true"><i></i></span>
      <div class="agent-identity">
        <h2 id="agent-workspace-title" ref="heading" tabindex="-1">{{ agent.name }}</h2>
        <p class="agent-context">{{ floorLabel }} · {{ teamName }}</p>
      </div>
      <span v-if="isLeader" class="agent-role">Leader</span>
      <button class="agent-icon-button" type="button" aria-label="关闭对话" @click="emit('close')">
        <i class="agent-close-icon" aria-hidden="true"></i>
      </button>
    </header>

    <nav class="agent-workspace-actions" aria-label="Agent 操作">
      <button class="agent-new-conversation" type="button" @click="createConversation">
        <i class="icon icon-plus" aria-hidden="true"></i>新建对话
      </button>
      <button type="button" :aria-pressed="view === 'history'" @click="show(view === 'history' ? 'conversation' : 'history')">
        历史对话
      </button>
      <button type="button" :aria-pressed="view === 'configuration'" @click="show(view === 'configuration' ? 'conversation' : 'configuration')">
        Agent 配置
      </button>
    </nav>

    <div ref="scrollArea" class="agent-workspace-scroll">
      <template v-if="view === 'conversation'">
        <p v-if="!activeConversation?.messages.length" class="agent-empty agent-empty-chat">从一条消息开始</p>
        <ol v-else class="agent-messages" aria-label="对话消息" aria-live="polite" aria-relevant="additions">
          <li v-for="message in activeConversation.messages" :key="message.id">
            <span class="sr-only">你发送的消息</span>{{ message.text }}
          </li>
        </ol>
      </template>

      <section v-else-if="view === 'history'" class="agent-detail">
        <div class="agent-detail-header">
          <h3 ref="subheading" tabindex="-1">历史对话</h3>
          <button type="button" @click="show('conversation')">返回对话</button>
        </div>
        <p v-if="!history.length" class="agent-empty">暂无历史对话</p>
        <ul v-else class="agent-history">
          <li v-for="conversation in history" :key="conversation.id">
            <button
              type="button"
              :aria-current="conversation.id === inbox.selectedId ? 'true' : undefined"
              @click="openConversation(conversation.id)"
            >
              <span>{{ conversation.title }}</span>
              <time :datetime="new Date(conversation.sentAt).toISOString()">{{ dateTime.format(conversation.sentAt) }}</time>
            </button>
          </li>
        </ul>
      </section>

      <section v-else class="agent-detail">
        <div class="agent-detail-header">
          <h3 ref="subheading" tabindex="-1">Agent 配置</h3>
          <button type="button" @click="show('conversation')">返回对话</button>
        </div>
        <section class="agent-profile-section">
          <h4>团队角色</h4>
          <p v-if="isLeader" ref="leaderStatus" tabindex="-1">已担任 Leader</p>
          <button v-else class="agent-set-leader" type="button" @click="setLeader">设为 Leader</button>
        </section>
        <section class="agent-profile-section">
          <h4>技能</h4>
          <ul v-if="agent.skills.length" class="agent-tool-list">
            <li v-for="(skill, index) in agent.skills" :key="index">{{ skill }}</li>
          </ul>
          <p v-else>未配置技能</p>
        </section>
        <section class="agent-profile-section">
          <h4>MCP 工具</h4>
          <ul v-if="agent.mcpTools.length" class="agent-tool-list">
            <li v-for="(tool, index) in agent.mcpTools" :key="index">{{ tool }}</li>
          </ul>
          <p v-else>未接入 MCP 工具</p>
        </section>
        <section class="agent-profile-section">
          <h4>系统提示词</h4>
          <p class="agent-system-prompt">{{ agent.systemPrompt }}</p>
        </section>
      </section>
    </div>

    <form v-if="view === 'conversation'" class="agent-composer" @submit.prevent="send">
      <div class="agent-composer-input">
        <textarea
          ref="composer"
          v-model="draft"
          rows="2"
          maxlength="4000"
          aria-label="消息"
          aria-describedby="agent-model-status"
          placeholder="给这个 Agent 发消息"
          @keydown.enter="sendWithKeyboard"
        ></textarea>
        <button type="submit" :disabled="!draft.trim()" @mousedown.prevent>发送</button>
      </div>
      <p id="agent-model-status">仅保存在当前页面 · 未接入模型</p>
    </form>
  </aside>
</template>

<style src="./agentWorkspace.css" scoped></style>
