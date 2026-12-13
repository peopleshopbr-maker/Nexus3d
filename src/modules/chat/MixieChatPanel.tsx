import React, { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Sparkles,
  Send,
  Square,
  Mic,
  MicOff,
  Paperclip,
  BookOpen,
  History,
  Plus,
  Trash2,
  Edit2,
  ThumbsUp,
  ThumbsDown,
  ChevronDown,
  ChevronRight,
  Copy,
  Check,
  ExternalLink,
  Minimize2,
  PanelLeftClose,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Clock,
} from 'lucide-react';
import { useProjectStore, getActiveScene, makeUuid } from '../../store/projectStore';
import { TEXT_MODEL_OPTIONS } from '../../config/geminiModels';
import { useChatStore } from '../../store/chatStore';
import { useSettingsStore } from '../../store/settingsStore';
import { runMixieTurn, abortActiveMixieTurn, resolvePendingAskUser } from '../agent/agentLoop';
import type { ToolStep } from '../../store/types';
import { IconButton, Button, Select } from '../../components/ui';

const SUGGESTIONS = [
  'Crie uma mesa com 4 pernas e um vaso em cima',
  'Aplique material dourado metálico no objeto selecionado e adicione uma luz pontual',
  'Organize os objetos da cena em coleções e inspecione a vista',
];

const CodeBlock: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const [copied, setCopied] = useState(false);
  const text = String(children ?? '').replace(/\n$/, '');
  return (
    <div className="relative my-2 rounded-[8px] bg-[#0C0C0D] border border-[#414141]/60 overflow-hidden">
      <button
        type="button"
        onClick={() => {
          navigator.clipboard?.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        className="absolute right-2 top-1.5 px-1.5 py-0.5 rounded bg-[#1C1C1E] text-[10px] text-[#BDBDBD] hover:text-white flex items-center gap-1 cursor-pointer"
      >
        {copied ? <Check className="w-3 h-3 text-[#4169E1]" /> : <Copy className="w-3 h-3" />}
        <span>{copied ? 'Copiado' : 'Copiar'}</span>
      </button>
      <pre className="p-2.5 pr-16 overflow-x-auto text-[11px] font-mono text-[#E2E8F0]">{text}</pre>
    </div>
  );
};

const ToolStepPill: React.FC<{ step: ToolStep }> = ({ step }) => {
  const [expanded, setExpanded] = useState(false);

  const statusBadge =
    step.status === 'PLANNING' ? (
      <span className="inline-flex items-center gap-1 text-[10px] text-[#8A8A8A]">
        <Clock className="w-3 h-3" /> PLANNING
      </span>
    ) : step.status === 'RUNNING' ? (
      <span className="inline-flex items-center gap-1 text-[10px] text-[#E0A93B]">
        <Loader2 className="w-3 h-3 animate-spin" /> RUNNING
      </span>
    ) : step.status === 'DONE' ? (
      <span className="inline-flex items-center gap-1 text-[10px] text-[#4169E1]">
        <CheckCircle2 className="w-3 h-3" /> DONE {step.durationMs !== undefined ? `(${step.durationMs}ms)` : ''}
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 text-[10px] text-[#E5484D]">
        <AlertCircle className="w-3 h-3" /> ERROR
      </span>
    );

  return (
    <div className="rounded-[8px] bg-[#161617] border border-[#414141]/45 overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded(e => !e)}
        className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-white/4 cursor-pointer"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {expanded ? (
            <ChevronDown className="w-3 h-3 text-[#8A8A8A] shrink-0" />
          ) : (
            <ChevronRight className="w-3 h-3 text-[#8A8A8A] shrink-0" />
          )}
          <span className="font-mono text-[11px] text-[#F2F2F2] truncate">{step.name}</span>
        </div>
        {statusBadge}
      </button>
      {expanded && (
        <div className="px-2.5 pb-2 pt-1 border-t border-[#414141]/30 text-[10px] font-mono space-y-1 bg-[#0C0C0D]/60">
          <div className="text-[#8A8A8A] break-all">
            args: <span className="text-[#BDBDBD]">{JSON.stringify(step.args)}</span>
          </div>
          {step.resultSummary && (
            <div className="text-[#4169E1]">res: {step.resultSummary}</div>
          )}
          {step.receiptId && (
            <div className="text-[#5E5E5E]">receipt: {step.receiptId.slice(0, 12)}…</div>
          )}
          {step.error && <div className="text-[#E5484D]">erro: {step.error}</div>}
        </div>
      )}
    </div>
  );
};

interface MixieChatPanelProps {
  onOpenRules: () => void;
  onOpenLlmSettings: () => void;
  /** Só no modo flutuante: permite arrastar pelo cabeçalho. */
  draggable?: boolean;
  onPointerDown?: (e: React.PointerEvent<HTMLElement>) => void;
  /** Recolhe o painel (mantém estado, libera espaço). */
  onMinimize?: () => void;
}

export const MixieChatPanel: React.FC<MixieChatPanelProps> = ({
  onOpenRules,
  onOpenLlmSettings,
  draggable = false,
  onPointerDown,
  onMinimize,
}) => {
  const project = useProjectStore(s => s.project);
  const scene = getActiveScene(project);
  const agentBuildMode = useProjectStore(s => s.agentBuildMode);
  const setAgentBuildMode = useProjectStore(s => s.setAgentBuildMode);
  const mergeAgentLane = useProjectStore(s => s.mergeAgentLane);

  const sessions = useChatStore(s => s.sessions);
  const activeSessionByScene = useChatStore(s => s.activeSessionByScene);
  const isRunning = useChatStore(s => s.isRunning);
  const sessionTokens = useChatStore(s => s.sessionTokens);
  const pendingAttachments = useChatStore(s => s.pendingAttachments);

  const ensureSessionForScene = useChatStore(s => s.ensureSessionForScene);
  const createSessionForScene = useChatStore(s => s.createSessionForScene);
  const setActiveSessionForScene = useChatStore(s => s.setActiveSessionForScene);
  const renameSession = useChatStore(s => s.renameSession);
  const deleteSession = useChatStore(s => s.deleteSession);
  const setFeedback = useChatStore(s => s.setFeedback);
  const addAttachment = useChatStore(s => s.addAttachment);
  const removeAttachment = useChatStore(s => s.removeAttachment);
  const clearAttachments = useChatStore(s => s.clearAttachments);

  const llm = useSettingsStore(s => s.llm);
  const setLlmModels = useSettingsStore(s => s.setLlmModels);
  const layout = useSettingsStore(s => s.layout);
  const updateLayout = useSettingsStore(s => s.updateLayout);

  const [input, setInput] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [listening, setListening] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const sceneSessions = sessions.filter(s => s.sceneId === scene.id);
  const activeSessionId = activeSessionByScene[scene.id];
  const currentSession =
    sceneSessions.find(s => s.id === activeSessionId) || sceneSessions[0] || ensureSessionForScene(scene.id);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [currentSession.messages.length, isRunning]);

  const handleSend = async (overrideText?: string) => {
    const text = overrideText ?? input;
    if (!text.trim() && pendingAttachments.length === 0) return;
    const atts = [...pendingAttachments];
    if (!overrideText) setInput('');
    clearAttachments();
    await runMixieTurn(text, atts);
  };

  const handleAttachFiles = (files: FileList | null) => {
    if (!files) return;
    Array.from(files).forEach(file => {
      if (!file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const b64 = res.includes(',') ? res.split(',')[1] : res;
        addAttachment({
          id: makeUuid(),
          kind: 'image',
          label: file.name,
          mimeType: file.type,
          dataBase64: b64,
        });
      };
      reader.readAsDataURL(file);
    });
  };

  const toggleVoice = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) return;
    const rec = new SpeechRec() as {
      lang: string;
      interimResults: boolean;
      onresult: (evt: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onerror: () => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    };
    rec.lang = 'pt-BR';
    rec.interimResults = false;
    rec.onresult = evt => {
      const transcript = evt.results?.[0]?.[0]?.transcript || '';
      if (transcript) setInput(prev => (prev ? `${prev} ${transcript}` : transcript));
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const filteredSessions = sceneSessions.filter(s =>
    s.title.toLowerCase().includes(historySearch.toLowerCase())
  );

  return (
    <div
      onDragOver={e => e.preventDefault()}
      onDrop={e => {
        e.preventDefault();
        const objData = e.dataTransfer.getData('text/mixar-object');
        if (objData) {
          try {
            const parsed = JSON.parse(objData) as { id: string; name: string };
            addAttachment({
              id: makeUuid(),
              kind: 'object',
              label: parsed.name,
              objectId: parsed.id,
            });
          } catch {
            // ignore
          }
          return;
        }
        handleAttachFiles(e.dataTransfer.files);
      }}
      className="flex flex-col h-full bg-[#18181B] text-[#F4F4F5]"
    >
      {/*
       * CABEÇALHO ÚNICO (36px). Antes existiam DUAS barras seguidas: a da
       * janela flutuante (App) e esta. Agora titulo + status + contexto + ações
       * vivem num só lugar. O arrasto só existe no modo flutuante (`draggable`).
       */}
      <div
        className={`h-9 px-2.5 border-b border-[#27272A] flex items-center justify-between gap-2 shrink-0 bg-[#121214] ${
          draggable ? 'cursor-move' : ''
        }`}
        onPointerDown={e => {
          if (!draggable || !onPointerDown) return;
          if ((e.target as HTMLElement).closest('button')) return;
          onPointerDown(e);
        }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="w-5 h-5 rounded-[5px] bg-[#4169E1]/20 border border-[#4169E1]/40 flex items-center justify-center shrink-0">
            <Sparkles className="w-3 h-3 text-[#4169E1]" />
          </div>
          <span className="text-xs font-semibold truncate">Assistente Motion</span>
          <span
            className="hidden lg:inline text-[10px] text-[#71717A] font-mono truncate max-w-[140px]"
            title={scene.isAgentLane ? `Lane: ${scene.name}` : `Cena: ${scene.name}`}
          >
            {scene.isAgentLane ? `Lane: ${scene.name}` : `Cena: ${scene.name}`}
          </span>
          <button
            type="button"
            onClick={() => setAgentBuildMode(agentBuildMode === 'sandbox' ? 'scene-build' : 'sandbox')}
            title="Alternar modo: Sandbox (ensaio) ↔ Scene-Build (escreve na cena)"
            className={`px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wide cursor-pointer ${
              agentBuildMode === 'sandbox'
                ? 'bg-[#2563EB]/20 text-[#93C5FD] border border-[#2563EB]/40'
                : 'bg-[#E0A93B]/20 text-[#E0A93B] border border-[#E0A93B]/40'
            }`}
          >
            {agentBuildMode === 'sandbox' ? 'Sandbox' : 'Scene-Build'}
          </button>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {scene.isAgentLane && (
            <Button size="xs" variant="primary" onClick={() => mergeAgentLane(scene.id)}>
              Mesclar Lane
            </Button>
          )}
          <IconButton active={historyOpen} onClick={() => setHistoryOpen(h => !h)} label="Histórico de conversas">
            <History className="w-3.5 h-3.5" />
          </IconButton>
          <IconButton onClick={onOpenRules} label="Regras personalizadas">
            <BookOpen className="w-3.5 h-3.5" />
          </IconButton>
          <IconButton
            onClick={() => updateLayout({ mixieFloating: !layout.mixieFloating })}
            label={layout.mixieFloating ? 'Acoplar na coluna esquerda' : 'Destacar janela flutuante'}
          >
            {layout.mixieFloating ? <PanelLeftClose className="w-3.5 h-3.5" /> : <ExternalLink className="w-3.5 h-3.5" />}
          </IconButton>
          <IconButton onClick={onMinimize} label="Minimizar Assistente Motion">
            <Minimize2 className="w-3.5 h-3.5" />
          </IconButton>
          <IconButton onClick={() => updateLayout({ mixieOpen: false })} label="Fechar painel Assistente Motion">
            <X className="w-3.5 h-3.5" />
          </IconButton>
        </div>
      </div>

      {/* Conversation History Drawer */}
      {historyOpen && (
        <div className="border-b border-[#414141]/45 bg-[#0C0C0D] p-2.5 space-y-2 max-h-56 overflow-y-auto shrink-0">
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              placeholder="Buscar conversas..."
              value={historySearch}
              onChange={e => setHistorySearch(e.target.value)}
              className="flex-1 h-7 px-2 rounded-[6px] bg-[#161617] border border-[#414141]/50 text-xs focus:outline-none focus:border-[#4169E1]"
            />
            <Button
              size="xs"
              variant="primary"
              onClick={() => {
                createSessionForScene(scene.id, `Conversa ${sceneSessions.length + 1}`);
                setHistoryOpen(false);
              }}
            >
              <Plus className="w-3 h-3" /> Nova
            </Button>
          </div>
          <div className="space-y-1">
            {filteredSessions.map(sess => (
              <div
                key={sess.id}
                onClick={() => {
                  setActiveSessionForScene(scene.id, sess.id);
                  setHistoryOpen(false);
                }}
                className={`flex items-center justify-between px-2 py-1.5 rounded-[6px] text-xs cursor-pointer ${
                  sess.id === currentSession.id
                    ? 'bg-[#4169E1]/20 text-[#F2F2F2] border border-[#4169E1]/40'
                    : 'hover:bg-white/5 text-[#BDBDBD]'
                }`}
              >
                <span className="truncate flex-1">{sess.title}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      const nextTitle = `${sess.title} *`;
                      renameSession(sess.id, nextTitle);
                    }}
                    className="p-0.5 text-[#8A8A8A] hover:text-white"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>
                  {sceneSessions.length > 1 && (
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        deleteSession(sess.id);
                      }}
                      className="p-0.5 text-[#8A8A8A] hover:text-[#E5484D]"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Message Stream */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
        {currentSession.messages.length === 0 ? (
          <div className="py-4 space-y-2.5">
            <div className="p-3 rounded-[10px] bg-[#0C0C0D] border border-[#27272A] text-[#A1A1AA] leading-relaxed">
              Sou o <strong className="text-[#F4F4F5]">Assistente Motion</strong>. Posso inspecionar a cena,
              modelar hierarquias 3D, ajustar materiais PBR, luzes e verificar o viewport visualmente.
            </div>
            {/*
             * Sugestões em CHIPS horizontais (não 3 cards verticais): não
             * roubam altura do chat. Quebram linha quando o painel é estreito.
             */}
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTIONS.map(sug => (
                <button
                  key={sug}
                  type="button"
                  onClick={() => handleSend(sug)}
                  title={sug}
                  className="max-w-full truncate text-[11px] px-2.5 py-1 rounded-full bg-zinc-800/90 border border-zinc-700/60 hover:border-[#4169E1]/60 hover:text-white text-[#D4D4D8] transition-colors cursor-pointer"
                >
                  {sug}
                </button>
              ))}
            </div>
          </div>
        ) : (
          currentSession.messages.map(msg => (
            <div key={msg.id} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
              <div
                className={`max-w-[94%] rounded-[10px] p-2.5 ${
                  msg.role === 'user'
                    ? 'bg-[#4169E1] text-white'
                    : 'bg-[#0C0C0D] border border-[#414141]/50 text-[#F2F2F2]'
                }`}
              >
                {msg.attachments && msg.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-1 mb-1.5">
                    {msg.attachments.map(a => (
                      <span
                        key={a.id}
                        className="px-1.5 py-0.5 rounded bg-black/25 text-[10px] font-mono"
                      >
                        @{a.label}
                      </span>
                    ))}
                  </div>
                )}

                {msg.steps && msg.steps.length > 0 && (
                  <div className="space-y-1 mb-2">
                    {msg.steps.map(st => (
                      <ToolStepPill key={st.id} step={st} />
                    ))}
                  </div>
                )}

                {msg.askUser && (
                  <div className="my-2 p-2 rounded-[8px] bg-[#161617] border border-[#E0A93B]/45 space-y-2">
                    <div className="text-[11px] text-[#F2F2F2] font-medium">{msg.askUser.question}</div>
                    {msg.askUser.resolvedAnswer ? (
                      <div className="text-[10px] text-[#4169E1] font-mono">
                        Selecionado: {msg.askUser.resolvedAnswer}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {msg.askUser.options.map(opt => (
                          <Button
                            key={opt}
                            size="xs"
                            variant="secondary"
                            onClick={() => resolvePendingAskUser(opt)}
                          >
                            {opt}
                          </Button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {msg.content && (
                  <div className="prose prose-invert prose-xs max-w-none leading-relaxed break-words">
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
                      components={{
                        code({ className, children, ...props }) {
                          const isBlock = Boolean(className) || String(children).includes('\n');
                          if (isBlock) return <CodeBlock>{children}</CodeBlock>;
                          return (
                            <code className="px-1 py-0.5 rounded bg-black/35 font-mono text-[11px]" {...props}>
                              {children}
                            </code>
                          );
                        },
                      }}
                    >
                      {msg.content}
                    </ReactMarkdown>
                  </div>
                )}

                {msg.interrupted && (
                  <div className="mt-1.5 text-[10px] text-[#E0A93B] font-mono">Turno interrompido</div>
                )}

                {msg.role === 'assistant' && msg.content && !isRunning && (
                  <div className="mt-2 pt-1.5 border-t border-[#414141]/30 flex items-center justify-between text-[10px] text-[#8A8A8A]">
                    <span>{msg.timestamp}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setFeedback(currentSession.id, msg.id, msg.feedback === 'up' ? null : 'up')}
                        className={`p-1 rounded hover:bg-white/5 cursor-pointer ${
                          msg.feedback === 'up' ? 'text-[#4169E1]' : ''
                        }`}
                      >
                        <ThumbsUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setFeedback(currentSession.id, msg.id, msg.feedback === 'down' ? null : 'down')}
                        className={`p-1 rounded hover:bg-white/5 cursor-pointer ${
                          msg.feedback === 'down' ? 'text-[#E5484D]' : ''
                        }`}
                      >
                        <ThumbsDown className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>

      {/* Pending Attachments Chips */}
      {pendingAttachments.length > 0 && (
        <div className="px-3 py-1.5 border-t border-[#414141]/35 flex flex-wrap gap-1.5 bg-[#0C0C0D]">
          {pendingAttachments.map(att => (
            <span
              key={att.id}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#4169E1]/20 border border-[#4169E1]/40 text-[10px] text-[#F2F2F2]"
            >
              <span>{att.label}</span>
              <button type="button" onClick={() => removeAttachment(att.id)} className="hover:text-[#E5484D] cursor-pointer">
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Footer: Composer, Model Picker, Voice, Attach, Tokens */}
      <div className="p-2.5 border-t border-[#414141]/45 bg-[#161617] space-y-2 shrink-0">
        <div className="mixar-glass-focus rounded-[10px] bg-[#0C0C0D] border border-[#414141]/60 p-2 flex items-end gap-2">
          <textarea
            rows={2}
            placeholder={
              isRunning
                ? 'Envie uma interjeição para o Assistente Motion no próximo passo...'
                : 'Peça ao Assistente Motion (Enter envia, Shift+Enter quebra linha)...'
            }
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            className="flex-1 bg-transparent text-xs text-[#F2F2F2] placeholder-[#5E5E5E] resize-none focus:outline-none max-h-24"
          />
          {isRunning ? (
            <div className="flex flex-col gap-1">
              <IconButton variant="danger" onClick={abortActiveMixieTurn} label="Parar execução">
                <Square className="w-3.5 h-3.5 fill-current" />
              </IconButton>
              {input.trim() && (
                <IconButton variant="accent" onClick={() => handleSend()} label="Enviar interjeição">
                  <Send className="w-3.5 h-3.5" />
                </IconButton>
              )}
            </div>
          ) : (
            <IconButton
              variant="accent"
              onClick={() => handleSend()}
              disabled={!input.trim() && pendingAttachments.length === 0}
              label="Enviar"
            >
              <Send className="w-3.5 h-3.5" />
            </IconButton>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 text-[10px]">
          <div className="flex items-center gap-1">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              onChange={e => handleAttachFiles(e.target.files)}
              className="hidden"
            />
            <IconButton onClick={() => fileRef.current?.click()} label="Anexar imagem">
              <Paperclip className="w-3.5 h-3.5" />
            </IconButton>
            <IconButton active={listening} onClick={toggleVoice} label="Ditado por voz">
              {listening ? <MicOff className="w-3.5 h-3.5 text-[#E5484D]" /> : <Mic className="w-3.5 h-3.5" />}
            </IconButton>
            {llm.activeProvider === 'gemini' ? (
              <Select
                value={llm.textModel}
                onChange={v => setLlmModels({ textModel: v })}
                ariaLabel="Modelo Gemini"
                options={TEXT_MODEL_OPTIONS.map(m => ({ value: m.id, label: m.label }))}
              />
            ) : (
              <button
                type="button"
                onClick={onOpenLlmSettings}
                className="px-2 py-1 rounded-[6px] bg-[#0C0C0D] border border-[#414141]/50 text-[#BDBDBD] hover:text-white truncate max-w-[130px] cursor-pointer"
              >
                {llm.providers[llm.activeProvider].selectedModel}
              </button>
            )}
          </div>
          <span className="font-mono text-[#8A8A8A]" title="Tokens acumulados na sessão">
            {sessionTokens.toLocaleString()} tok
          </span>
        </div>
      </div>
    </div>
  );
};




