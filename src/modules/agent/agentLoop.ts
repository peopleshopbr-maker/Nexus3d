import { useProjectStore, getActiveScene, makeUuid } from '../../store/projectStore';
import { useChatStore } from '../../store/chatStore';
import { useSettingsStore } from '../../store/settingsStore';
import type { ChatAttachment, ChatMessage, ToolStep } from '../../store/types';
import { LLMClient, type LLMMessage } from '../llm/client';
import { MIXIE_TOOLS } from './toolsRegistry';
import { buildMixieSystemPrompt } from './prompts';
import { executeAgentTool, executionGateDelay } from './executor';

const MAX_STEPS_PER_TURN = 25;

let activeAbortController: AbortController | null = null;
let pendingAskResolver: ((answer: string) => void) | null = null;

export function abortActiveMixieTurn() {
  activeAbortController?.abort();
  if (pendingAskResolver) {
    pendingAskResolver('Cancelado pelo usuário');
    pendingAskResolver = null;
  }
}

export function resolvePendingAskUser(answer: string) {
  if (pendingAskResolver) {
    const fn = pendingAskResolver;
    pendingAskResolver = null;
    fn(answer);
  }
}

export async function runMixieTurn(userText: string, attachments: ChatAttachment[] = []): Promise<void> {
  const trimmed = userText.trim();
  if (!trimmed && attachments.length === 0) return;

  const chatStore = useChatStore.getState();
  const projectStore = useProjectStore.getState();
  const settingsStore = useSettingsStore.getState();

  // If a turn is already running, queue message as an interjection
  if (chatStore.isRunning) {
    chatStore.enqueueInterjection(trimmed);
    const activeScene = getActiveScene(projectStore.project);
    const session = chatStore.ensureSessionForScene(activeScene.id);
    chatStore.appendMessage(session.id, {
      id: makeUuid(),
      role: 'user',
      content: `[Interjeição] ${trimmed}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });
    return;
  }

  // Handle Scene-build vs Sandbox mode
  let targetScene = getActiveScene(projectStore.project);
  if (projectStore.agentBuildMode === 'scene-build' && !targetScene.isAgentLane) {
    targetScene = projectStore.ensureAgentLane(targetScene.id);
    projectStore.pushToast('info', 'Lane criada', `Mixie operando em ${targetScene.name}`);
  }

  const session = chatStore.ensureSessionForScene(targetScene.id);
  const turnId = `turn_${makeUuid().slice(0, 8)}`;
  const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  // Append user message
  let enrichedUserPrompt = trimmed;
  const objectChips = attachments.filter(a => a.kind === 'object');
  if (objectChips.length > 0) {
    enrichedUserPrompt += `\n\n[Objetos referenciados do Outliner: ${objectChips.map(c => c.label).join(', ')}]`;
  }
  const imageAtts = attachments.filter(a => (a.kind === 'image' || a.kind === 'scribble') && a.dataBase64);

  const userMsg: ChatMessage = {
    id: makeUuid(),
    turnId,
    role: 'user',
    content: trimmed || '(Anotação visual enviada)',
    timestamp,
    attachments: attachments.length > 0 ? attachments : undefined,
  };
  chatStore.appendMessage(session.id, userMsg);

  // Create empty assistant turn placeholder message
  const assistantMsgId = makeUuid();
  chatStore.appendMessage(session.id, {
    id: assistantMsgId,
    turnId,
    role: 'assistant',
    content: '',
    timestamp,
    steps: [],
  });

  // Group entire turn into ONE undo snapshot
  projectStore.beginAgentTurnUndo(turnId, `Mixie: ${trimmed.slice(0, 36)}`);
  activeAbortController = new AbortController();
  chatStore.setRunning(true, turnId);

  const isPt =
    settingsStore.interfacePrefs.useTranslation &&
    (settingsStore.interfacePrefs.language === 'pt_BR' || settingsStore.interfacePrefs.language === 'AUTO');

  const selectedName = projectStore.selectedId
    ? targetScene.objects[projectStore.selectedId]?.name ?? null
    : null;
  const systemInstruction = buildMixieSystemPrompt(
    targetScene,
    projectStore.project.rules,
    isPt,
    settingsStore.layout.activeSpace,
    selectedName
  );

  // Build LLM history from recent messages in session
  const priorMessages = session.messages.slice(-12);
  const llmMessages: LLMMessage[] = [];
  for (const pm of priorMessages) {
    if (pm.role === 'user') {
      llmMessages.push({ role: 'user', content: pm.content });
    } else if (pm.role === 'assistant' && pm.content) {
      llmMessages.push({ role: 'assistant', content: pm.content });
    }
  }
  llmMessages.push({
    role: 'user',
    content: enrichedUserPrompt,
    images: imageAtts.map(a => ({
      mimeType: a.mimeType || 'image/png',
      data: a.dataBase64!,
    })),
  });

  let stepCount = 0;
  let accumulatedText = '';

  try {
    while (stepCount < MAX_STEPS_PER_TURN) {
      if (activeAbortController.signal.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      // Check user interjections before next LLM round
      const interjections = useChatStore.getState().drainInterjections();
      if (interjections.length > 0) {
        llmMessages.push({
          role: 'user',
          content: `[Mensagem interjetada pelo usuário durante a execução]: ${interjections.join(' | ')}`,
        });
      }

      const providerId = settingsStore.llm.activeProvider;
      const providerConfig = settingsStore.llm.providers[providerId];
      const model =
        providerId === 'gemini' ? settingsStore.llm.textModel : providerConfig.selectedModel;

      let streamingTextForStep = '';
      const llmResp = await LLMClient.chat({
        provider: providerId,
        providerConfig,
        model,
        systemInstruction,
        messages: llmMessages,
        tools: MIXIE_TOOLS,
        stream: providerId === 'gemini',
        signal: activeAbortController.signal,
        onToken: delta => {
          streamingTextForStep += delta;
          useChatStore.getState().updateMessage(session.id, assistantMsgId, {
            content: accumulatedText + streamingTextForStep,
          });
        },
      });

      useChatStore.getState().addTokens(llmResp.usage.totalTokens);

      if (llmResp.text) {
        accumulatedText += (accumulatedText ? '\n\n' : '') + llmResp.text;
        useChatStore.getState().updateMessage(session.id, assistantMsgId, {
          content: accumulatedText,
          tokenCount: llmResp.usage.totalTokens,
        });
      }

      if (!llmResp.toolCalls || llmResp.toolCalls.length === 0) {
        break;
      }

      // Append assistant message with tool calls to LLM context
      llmMessages.push({
        role: 'assistant',
        content: llmResp.text || undefined,
        toolCalls: llmResp.toolCalls,
        rawModelParts: llmResp.rawModelParts,
      });

      const toolResultsForRound: { id: string; name: string; response: unknown }[] = [];

      // FIFO Queue: one tool at a time
      for (const tc of llmResp.toolCalls) {
        if (activeAbortController.signal.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }
        if (stepCount >= MAX_STEPS_PER_TURN) break;
        stepCount++;

        const stepId = `step_${makeUuid().slice(0, 8)}`;
        const planningStep: ToolStep = {
          id: stepId,
          turnId,
          name: tc.name,
          args: tc.args,
          status: 'PLANNING',
        };
        useChatStore.getState().upsertToolStep(session.id, assistantMsgId, planningStep);

        // 50ms execution gate so PLANNING pill paints first
        await executionGateDelay(50);

        useChatStore.getState().upsertToolStep(session.id, assistantMsgId, {
          ...planningStep,
          status: 'RUNNING',
        });

        const t0 = performance.now();
        const result = await executeAgentTool(tc.name, tc.args, targetScene.id, {
          askUser: async (question, options) => {
            const askId = makeUuid();
            useChatStore.getState().updateMessage(session.id, assistantMsgId, {
              askUser: { id: askId, question, options },
            });
            const answer = await new Promise<string>(resolve => {
              pendingAskResolver = resolve;
            });
            useChatStore.getState().updateMessage(session.id, assistantMsgId, {
              askUser: { id: askId, question, options, resolvedAnswer: answer },
            });
            return answer;
          },
        });
        const durationMs = Math.round(performance.now() - t0);

        useChatStore.getState().upsertToolStep(session.id, assistantMsgId, {
          ...planningStep,
          status: result.error ? 'ERROR' : 'DONE',
          resultSummary: result.summary,
          error: result.error,
          durationMs,
          receiptId: result.receiptId,
          changedIds: result.changedIds,
        });

        toolResultsForRound.push({
          id: tc.id,
          name: tc.name,
          response: result.response,
        });
      }

      llmMessages.push({
        role: 'tool',
        toolResults: toolResultsForRound,
      });
    }

    useProjectStore.getState().commitAgentTurnUndo();
  } catch (err) {
    const isAbort = err instanceof DOMException && err.name === 'AbortError';
    const message = err instanceof Error ? err.message : String(err);
    useProjectStore.getState().commitAgentTurnUndo();
    useChatStore.getState().updateMessage(session.id, assistantMsgId, {
      interrupted: isAbort,
      content: isAbort
        ? accumulatedText || 'Execução interrompida pelo usuário.'
        : `${accumulatedText ? accumulatedText + '\n\n' : ''}**Erro ao executar Mixie:** ${message}`,
    });
    if (!isAbort) {
      useProjectStore.getState().pushToast('error', 'Erro na Mixie', message);
    }
  } finally {
    activeAbortController = null;
    pendingAskResolver = null;
    useChatStore.getState().setRunning(false, null);
  }
}
