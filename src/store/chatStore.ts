import { create } from 'zustand';
import { get as idbGet, set as idbSet } from 'idb-keyval';
import type { ChatSession, ChatMessage, ToolStep, ChatAttachment } from './types';
import { makeUuid } from './projectStore';

const CHAT_IDB_KEY = 'mixar_web_chat_sessions_v1';

interface ChatStoreState {
  sessions: ChatSession[];
  activeSessionByScene: Record<string, string>;
  hydrated: boolean;
  isRunning: boolean;
  activeTurnId: string | null;
  interjectionQueue: string[];
  sessionTokens: number;

  hydrateChat: () => Promise<void>;
  ensureSessionForScene: (sceneId: string) => ChatSession;
  createSessionForScene: (sceneId: string, title?: string) => ChatSession;
  setActiveSessionForScene: (sceneId: string, sessionId: string) => void;
  renameSession: (sessionId: string, title: string) => void;
  deleteSession: (sessionId: string) => void;

  appendMessage: (sessionId: string, msg: ChatMessage) => void;
  updateMessage: (sessionId: string, msgId: string, patch: Partial<ChatMessage>) => void;
  upsertToolStep: (sessionId: string, msgId: string, step: ToolStep) => void;
  setFeedback: (sessionId: string, msgId: string, feedback: 'up' | 'down' | null) => void;
  addTokens: (count: number) => void;

  setRunning: (running: boolean, turnId?: string | null) => void;
  enqueueInterjection: (text: string) => void;
  drainInterjections: () => string[];

  pendingAttachments: ChatAttachment[];
  addAttachment: (att: ChatAttachment) => void;
  removeAttachment: (id: string) => void;
  clearAttachments: () => void;
}

let chatSaveTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleChatSave(sessions: ChatSession[], activeSessionByScene: Record<string, string>) {
  if (chatSaveTimer) clearTimeout(chatSaveTimer);
  chatSaveTimer = setTimeout(() => {
    idbSet(CHAT_IDB_KEY, { sessions, activeSessionByScene }).catch(() => {});
  }, 250);
}

export const useChatStore = create<ChatStoreState>((set, get) => ({
  sessions: [],
  activeSessionByScene: {},
  hydrated: false,
  isRunning: false,
  activeTurnId: null,
  interjectionQueue: [],
  sessionTokens: 0,
  pendingAttachments: [],

  hydrateChat: async () => {
    try {
      const saved = await idbGet<{
        sessions: ChatSession[];
        activeSessionByScene: Record<string, string>;
      }>(CHAT_IDB_KEY);
      if (saved && Array.isArray(saved.sessions)) {
        // Mark any leftover unfinished steps/turns on reload as interrupted for clean session recovery
        const recovered = saved.sessions.map(sess => ({
          ...sess,
          messages: sess.messages.map(m => ({
            ...m,
            interrupted: m.steps?.some(st => st.status === 'PLANNING' || st.status === 'RUNNING')
              ? true
              : m.interrupted,
            steps: m.steps?.map(st =>
              st.status === 'PLANNING' || st.status === 'RUNNING'
                ? { ...st, status: 'ERROR' as const, error: 'Sessão recarregada antes da conclusão.' }
                : st
            ),
          })),
        }));
        set({
          sessions: recovered,
          activeSessionByScene: saved.activeSessionByScene || {},
          hydrated: true,
        });
        return;
      }
    } catch {
      // Ignore idb errors
    }
    set({ hydrated: true });
  },

  ensureSessionForScene: sceneId => {
    const state = get();
    const activeId = state.activeSessionByScene[sceneId];
    const existing =
      state.sessions.find(s => s.id === activeId && s.sceneId === sceneId) ||
      state.sessions.find(s => s.sceneId === sceneId);
    if (existing) {
      if (state.activeSessionByScene[sceneId] !== existing.id) {
        const nextMap = { ...state.activeSessionByScene, [sceneId]: existing.id };
        set({ activeSessionByScene: nextMap });
        scheduleChatSave(state.sessions, nextMap);
      }
      return existing;
    }
    return get().createSessionForScene(sceneId, 'Conversa Principal');
  },

  createSessionForScene: (sceneId, title = 'Nova conversa') => {
    const sess: ChatSession = {
      id: `chat_${makeUuid().slice(0, 8)}`,
      sceneId,
      title,
      updatedAt: new Date().toISOString(),
      messages: [],
    };
    set(state => {
      const nextSessions = [sess, ...state.sessions];
      const nextMap = { ...state.activeSessionByScene, [sceneId]: sess.id };
      scheduleChatSave(nextSessions, nextMap);
      return { sessions: nextSessions, activeSessionByScene: nextMap };
    });
    return sess;
  },

  setActiveSessionForScene: (sceneId, sessionId) => {
    set(state => {
      const nextMap = { ...state.activeSessionByScene, [sceneId]: sessionId };
      scheduleChatSave(state.sessions, nextMap);
      return { activeSessionByScene: nextMap };
    });
  },

  renameSession: (sessionId, title) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    set(state => {
      const nextSessions = state.sessions.map(s => (s.id === sessionId ? { ...s, title: trimmed } : s));
      scheduleChatSave(nextSessions, state.activeSessionByScene);
      return { sessions: nextSessions };
    });
  },

  deleteSession: sessionId => {
    set(state => {
      const nextSessions = state.sessions.filter(s => s.id !== sessionId);
      scheduleChatSave(nextSessions, state.activeSessionByScene);
      return { sessions: nextSessions };
    });
  },

  appendMessage: (sessionId, msg) => {
    set(state => {
      const nextSessions = state.sessions.map(s =>
        s.id === sessionId
          ? { ...s, updatedAt: new Date().toISOString(), messages: [...s.messages, msg] }
          : s
      );
      scheduleChatSave(nextSessions, state.activeSessionByScene);
      return { sessions: nextSessions };
    });
  },

  updateMessage: (sessionId, msgId, patch) => {
    set(state => {
      const nextSessions = state.sessions.map(s =>
        s.id === sessionId
          ? {
              ...s,
              updatedAt: new Date().toISOString(),
              messages: s.messages.map(m => (m.id === msgId ? { ...m, ...patch } : m)),
            }
          : s
      );
      scheduleChatSave(nextSessions, state.activeSessionByScene);
      return { sessions: nextSessions };
    });
  },

  upsertToolStep: (sessionId, msgId, step) => {
    set(state => {
      const nextSessions = state.sessions.map(s => {
        if (s.id !== sessionId) return s;
        return {
          ...s,
          updatedAt: new Date().toISOString(),
          messages: s.messages.map(m => {
            if (m.id !== msgId) return m;
            const steps = m.steps || [];
            const idx = steps.findIndex(st => st.id === step.id);
            const nextSteps = idx === -1 ? [...steps, step] : steps.map((st, i) => (i === idx ? step : st));
            return { ...m, steps: nextSteps };
          }),
        };
      });
      scheduleChatSave(nextSessions, state.activeSessionByScene);
      return { sessions: nextSessions };
    });
  },

  setFeedback: (sessionId, msgId, feedback) => {
    get().updateMessage(sessionId, msgId, { feedback });
  },

  addTokens: count => set(s => ({ sessionTokens: s.sessionTokens + Math.max(0, count) })),

  setRunning: (isRunning, activeTurnId = null) => set({ isRunning, activeTurnId }),

  enqueueInterjection: text => {
    const trimmed = text.trim();
    if (!trimmed) return;
    set(s => ({ interjectionQueue: [...s.interjectionQueue, trimmed] }));
  },

  drainInterjections: () => {
    const q = get().interjectionQueue;
    if (q.length > 0) set({ interjectionQueue: [] });
    return q;
  },

  addAttachment: att => set(s => ({ pendingAttachments: [...s.pendingAttachments, att] })),
  removeAttachment: id => set(s => ({ pendingAttachments: s.pendingAttachments.filter(a => a.id !== id) })),
  clearAttachments: () => set({ pendingAttachments: [] }),
}));
