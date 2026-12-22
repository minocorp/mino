import Mention from "@tiptap/extension-mention";
import Placeholder from "@tiptap/extension-placeholder";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Command,
  FileText,
  Folder,
  Paperclip,
  Plus,
  Square,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { OpenQuestion } from "@mino/client";
import type {
  Agent,
  AgentCatalog,
  Attachment,
  Checkout,
  ModelChoice,
  Question,
  Session,
} from "@mino/proto";
import { sessionKey } from "@mino/state";

import { bridgeSync } from "../../client/bridge";
import { cn, effortDisplayName, fileFolder, fileName } from "../../lib/utils";
import { minoStore, useMino } from "../../state/useStore";
import { AgentMark, InlineRichText } from "../../components/ui/brand";
import { IconButton } from "../../components/ui/button";
import { Spinner } from "../../components/ui/kbd";
import { MenuItem, MenuSurface, Popover } from "../../components/ui/popover";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export interface PendingAttachment {
  id: string;
  name: string;
  mediaType?: string;
  previewUrl?: string;
  uploading: boolean;
  attachment?: Attachment;
}

interface SuggestionItem {
  id: string;
  kind: "file" | "folder" | "command";
  label: string;
  note: string;
  value: string;
}

interface ActiveTrigger {
  kind: "file" | "command";
  query: string;
  deleteLen: number;
}

export function Composer({
  host,
  projectId,
  checkout,
  session,
  isNewSession,
  extraAttachments,
  onClearExtraAttachments,
  onToast,
}: {
  host: string;
  projectId: string | null;
  checkout: Checkout;
  session: Session | null;
  isNewSession: boolean;
  extraAttachments: PendingAttachment[];
  onClearExtraAttachments: (id: string) => void;
  onToast: (title: string, detail?: string, tone?: "default" | "error") => void;
}) {
  const hosts = useMino((s) => s.hosts);
  const lastChoice = useMino((s) => s.lastChoice);
  const currentHost = hosts.find((h) => h.id === host) ?? hosts[0];
  const sKey = session ? sessionKey(host, session.id) : "new-session";
  const hydrated = useMino((s) => (session ? s.hydratedSessions[sKey] : undefined));
  const savedDraft = useMino((s) => s.drafts[sKey]);
  const savedDraftChoice = useMino((s) => s.draftChoices[sKey]);

  const [catalogs, setCatalogs] = useState<AgentCatalog[]>(currentHost?.agents ?? []);
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [isBusy, setIsBusy] = useState(false);
  const [plusOpen, setPlusOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [hoveredModelKey, setHoveredModelKey] = useState<string | null>(null);
  const [trigger, setTrigger] = useState<ActiveTrigger | null>(null);
  const [fileMatches, setFileMatches] = useState<Array<{ path: string; is_folder: boolean }>>([]);
  const [suggestionIndex, setSuggestionIndex] = useState(0);
  const [isEmpty, setIsEmpty] = useState(true);

  // Multi-step question state
  const [questionAnswers, setQuestionAnswers] = useState<string[]>([]);
  const [questionPicks, setQuestionPicks] = useState<Record<number, string[]>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  const openQuestion: OpenQuestion | null = useMemo(() => {
    const turns = hydrated?.turns ?? [];
    for (let i = turns.length - 1; i >= 0; i--) {
      if (turns[i].question) return turns[i].question;
    }
    return null;
  }, [hydrated?.turns]);

  useEffect(() => {
    setQuestionAnswers([]);
    setQuestionPicks({});
  }, [openQuestion?.entry]);

  useEffect(() => {
    if (currentHost?.agents?.length) {
      setCatalogs(currentHost.agents);
    }
  }, [currentHost?.agents]);

  useEffect(() => {
    let cancelled = false;
    const proj = session ? session.project : projectId;
    void bridgeSync()
      .rpc(host, "agents/list", { project: proj ?? null })
      .then((list) => {
        if (!cancelled && list.length > 0) setCatalogs(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [host, projectId, session?.id, session?.project]);

  const visibleCatalogs = useMemo(
    () => (isNewSession || !session ? catalogs : catalogs.filter((c) => c.agent === session.agent)),
    [catalogs, isNewSession, session],
  );

  const choice: ModelChoice | null = useMemo(() => {
    if (session) {
      return savedDraftChoice ?? { agent: session.agent, model: session.model, effort: session.effort };
    }
    return resolveStartingChoice(visibleCatalogs, lastChoice);
  }, [session, savedDraftChoice, visibleCatalogs, lastChoice]);

  const setChoice = (next: ModelChoice) => {
    if (session) {
      minoStore.getState().setDraftChoice(sKey, next);
    } else {
      minoStore.getState().setLastChoice(next);
    }
  };

  const qStep = openQuestion ? Math.min(questionAnswers.length, Math.max(0, openQuestion.questions.length - 1)) : 0;
  const currentQuestion: Question | null = openQuestion ? (openQuestion.questions[qStep] ?? null) : null;
  const currentPicks = questionPicks[qStep] ?? [];
  const isMessageMode = !openQuestion;

  const isRunning = session?.status === "working";
  const queued = session?.queued ?? [];
  const allAttachments = [...attachments, ...extraAttachments];
  const isUploading = allAttachments.some((a) => a.uploading);
  const hasQuestionPicks = Boolean(currentQuestion?.is_multiple && currentPicks.length > 0);
  const canSend =
    !isBusy &&
    !isUploading &&
    (isMessageMode
      ? choice !== null && (!isEmpty || allAttachments.length > 0)
      : hasQuestionPicks || !isEmpty);

  const activeAgentCommands = useMemo(() => {
    if (!choice) return [];
    return visibleCatalogs.find((c) => c.agent === choice.agent)?.commands ?? [];
  }, [visibleCatalogs, choice]);

  const suggestions = useMemo<SuggestionItem[]>(() => {
    if (!trigger) return [];
    if (trigger.kind === "command") {
      if (!isMessageMode) return [];
      const q = trigger.query.toLowerCase();
      const matched = activeAgentCommands.filter((c) => !q || c.name.toLowerCase().includes(q));
      const prefix = matched.filter((c) => c.name.toLowerCase().startsWith(q));
      const rest = matched.filter((c) => !c.name.toLowerCase().startsWith(q));
      return [...prefix, ...rest].slice(0, 10).map((c) => ({
        id: `cmd:${c.name}`,
        kind: "command",
        label: `/${c.name}`,
        note: c.description,
        value: `/${c.name}`,
      }));
    }
    return fileMatches.slice(0, 10).map((m) => ({
      id: `file:${m.path}`,
      kind: m.is_folder ? "folder" : "file",
      label: fileName(m.path),
      note: fileFolder(m.path),
      value: `@${m.path}`,
    }));
  }, [trigger, isMessageMode, activeAgentCommands, fileMatches]);

  useEffect(() => {
    if (!trigger || trigger.kind !== "file") {
      setFileMatches([]);
      return;
    }
    const root = session
      ? session.project
        ? ({ kind: "session", id: session.id } as const)
        : null
      : projectId
        ? ({ kind: "project", id: projectId } as const)
        : null;
    if (!root) {
      setFileMatches([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      void bridgeSync()
        .rpc(host, "files/search", { root, query: trigger.query })
        .then((res) => {
          if (!cancelled) setFileMatches(res);
        })
        .catch(() => {
          if (!cancelled) setFileMatches([]);
        });
    }, 80);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [trigger, host, session?.id, session?.project, projectId]);

  const placeholderText = isNewSession
    ? "Ask anything…"
    : currentQuestion
      ? currentQuestion.options.length === 0
        ? "Write your answer…"
        : "Or write another answer…"
      : "Reply…";
  const placeholderRef = useRef(placeholderText);
  placeholderRef.current = placeholderText;

  const handleSubmitRef = useRef<(delivery: "steer" | "queue") => void>(() => {});
  const pickDigitRef = useRef<(digit: number) => boolean>(() => false);
  const suggestionsRef = useRef(suggestions);
  suggestionsRef.current = suggestions;
  const suggestionIdxRef = useRef(suggestionIndex);
  suggestionIdxRef.current = suggestionIndex;
  const insertSuggestionRef = useRef<(item: SuggestionItem) => void>(() => {});

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: false,
        blockquote: false,
        bulletList: false,
        orderedList: false,
        codeBlock: false,
        horizontalRule: false,
      }),
      Placeholder.configure({
        placeholder: () => placeholderRef.current,
      }),
      Mention.configure({
        HTMLAttributes: { class: "mino-mention" },
        renderText: ({ node }) => `@${node.attrs.id}`,
      }),
    ],
    content: savedDraft?.text ?? "",
    editorProps: {
      attributes: {
        "data-testid": "composer-editor",
      },
      handleKeyDown: (_view, event) => {
        if (event.isComposing || event.keyCode === 229) return false;
        if (event.altKey && /^[1-9]$/.test(event.key) && pickDigitRef.current(Number(event.key))) {
          event.preventDefault();
          return true;
        }
        const list = suggestionsRef.current;
        if (list.length > 0) {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setSuggestionIndex((i) => (i + 1) % list.length);
            return true;
          }
          if (event.key === "ArrowUp") {
            event.preventDefault();
            setSuggestionIndex((i) => (i - 1 + list.length) % list.length);
            return true;
          }
          if (event.key === "Tab" || event.key === "Enter") {
            event.preventDefault();
            insertSuggestionRef.current(list[suggestionIdxRef.current] ?? list[0]);
            return true;
          }
          if (event.key === "Escape") {
            event.preventDefault();
            setTrigger(null);
            return true;
          }
        }
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          handleSubmitRef.current(event.altKey ? "queue" : "steer");
          return true;
        }
        return false;
      },
      handlePaste: (_view, event) => {
        if (!isMessageMode) return false;
        const files = [...(event.clipboardData?.files ?? [])];
        if (files.length > 0) {
          event.preventDefault();
          void uploadFiles(files);
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: ed }) => {
      const text = ed.getText({ blockSeparator: "\n" });
      setIsEmpty(text.trim().length === 0);
      minoStore.getState().setDraft(sKey, { text, attachments: [] });

      const cursor = ed.state.selection.from;
      const before = ed.state.doc.textBetween(0, cursor, "\n");
      const cmdMatch = /^\/(\S*)$/.exec(before);
      if (cmdMatch && isMessageMode) {
        setTrigger({ kind: "command", query: cmdMatch[1], deleteLen: cmdMatch[0].length });
        setSuggestionIndex(0);
        return;
      }
      const tail = before.slice(Math.max(0, before.length - 80));
      const fileMatch = /(?:^|\s)@([^\s@]*)$/.exec(tail);
      if (fileMatch) {
        setTrigger({ kind: "file", query: fileMatch[1], deleteLen: fileMatch[1].length + 1 });
        setSuggestionIndex(0);
        return;
      }
      setTrigger(null);
    },
  });

  useEffect(() => {
    if (!editor) return;
    const text = savedDraft?.text ?? "";
    if (editor.getText({ blockSeparator: "\n" }) !== text) {
      editor.commands.setContent(text);
      setIsEmpty(text.trim().length === 0);
    }
  }, [sKey, savedDraft?.text, editor]);

  useEffect(() => {
    if (!editor) return;
    editor.view.dispatch(editor.state.tr);
  }, [editor, placeholderText]);

  // Auto-focus composer when opening a message screen
  useEffect(() => {
    if (editor && isMessageMode) {
      editor.commands.focus("end");
    }
  }, [editor, sKey, isMessageMode]);

  // Type-anywhere auto-focus + 1..9 question shortcut (matching ComposerField.swift watchKeys)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      const active = document.activeElement;
      if (
        active instanceof HTMLInputElement ||
        active instanceof HTMLTextAreaElement ||
        (active instanceof HTMLElement && active.isContentEditable)
      ) {
        return;
      }
      if (document.querySelector('[data-testid="command-palette"], [data-testid="settings-modal"], [data-testid="confirm-dialog"]')) {
        return;
      }
      if (/^[1-9]$/.test(e.key) && pickDigitRef.current(Number(e.key))) {
        e.preventDefault();
        return;
      }
      if (e.key.length === 1 && e.key !== " " && editor) {
        editor.commands.focus("end");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editor]);

  const insertSuggestion = (item: SuggestionItem) => {
    if (!editor || !trigger) return;
    const cursor = editor.state.selection.from;
    if (item.kind === "command") {
      editor
        .chain()
        .focus()
        .deleteRange({ from: Math.max(0, cursor - trigger.deleteLen), to: cursor })
        .insertContent(`${item.value} `)
        .run();
    } else {
      const rawPath = item.value.slice(1);
      editor
        .chain()
        .focus()
        .deleteRange({ from: Math.max(0, cursor - trigger.deleteLen), to: cursor })
        .insertContent([
          { type: "mention", attrs: { id: rawPath, label: fileName(rawPath) } },
          { type: "text", text: " " },
        ])
        .run();
    }
    setTrigger(null);
  };
  insertSuggestionRef.current = insertSuggestion;

  const uploadFiles = async (files: File[]) => {
    for (const file of files) {
      if (file.size > MAX_UPLOAD_BYTES) {
        onToast(`${file.name} is larger than 10 MB`, undefined, "error");
        continue;
      }
      const tempId = `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const previewUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined;
      setAttachments((prev) => [
        ...prev,
        { id: tempId, name: file.name, mediaType: file.type, previewUrl, uploading: true },
      ]);
      try {
        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let binary = "";
        for (const b of bytes) binary += String.fromCharCode(b);
        const uploaded = await bridgeSync().rpc(host, "uploads/add", {
          name: file.name,
          media_type: file.type || "application/octet-stream",
          data: btoa(binary),
        });
        setAttachments((prev) =>
          prev.map((a) => (a.id === tempId ? { ...a, uploading: false, attachment: uploaded } : a)),
        );
      } catch (err) {
        setAttachments((prev) => prev.filter((a) => a.id !== tempId));
        onToast(`Upload failed: ${file.name}`, String(err), "error");
      }
    }
  };

  const giveQuestionAnswer = useCallback(
    async (answer: string, step: number) => {
      if (!session || !openQuestion) return;
      const given = [...questionAnswers.slice(0, step), answer];
      if (given.length < openQuestion.questions.length) {
        setQuestionAnswers(given);
        editor?.commands.clearContent();
        return;
      }
      setIsBusy(true);
      try {
        await bridgeSync().rpc(host, "sessions/answer", {
          id: session.id,
          entry: openQuestion.entry,
          answers: given,
        });
        editor?.commands.clearContent();
        setQuestionAnswers([]);
        setQuestionPicks({});
      } catch (err) {
        onToast(String(err), undefined, "error");
      } finally {
        setIsBusy(false);
      }
    },
    [session, openQuestion, questionAnswers, host, editor, onToast],
  );

  const pickOption = useCallback(
    (label: string) => {
      if (!currentQuestion) return;
      if (currentQuestion.is_multiple) {
        setQuestionPicks((prev) => {
          const existing = prev[qStep] ?? [];
          const next = existing.includes(label)
            ? existing.filter((l) => l !== label)
            : currentQuestion.options.map((o) => o.label).filter((l) => l === label || existing.includes(l));
          return { ...prev, [qStep]: next };
        });
        return;
      }
      setQuestionPicks((prev) => ({ ...prev, [qStep]: [label] }));
      void giveQuestionAnswer(label, qStep);
    },
    [currentQuestion, qStep, giveQuestionAnswer],
  );

  pickDigitRef.current = (digit: number) => {
    if (!currentQuestion) return false;
    const opt = currentQuestion.options[digit - 1];
    if (!opt) return false;
    pickOption(opt.label);
    return true;
  };

  const handleStop = useCallback(async () => {
    if (!session) return;
    try {
      const returned = await bridgeSync().rpc(host, "sessions/stop", { id: session.id });
      if (returned?.text) {
        minoStore.getState().giveBackDraft(sKey, returned);
      }
    } catch (err) {
      onToast(String(err), undefined, "error");
    }
  }, [session, host, sKey, onToast]);

  const handleSubmit = useCallback(
    async (delivery: "steer" | "queue") => {
      const text = editor?.getText({ blockSeparator: "\n" }).trim() ?? "";
      if (!isMessageMode && currentQuestion) {
        const answer = currentQuestion.is_multiple
          ? [...currentPicks, text].filter(Boolean).join(", ")
          : text || currentPicks[0] || "";
        if (!answer) return;
        await giveQuestionAnswer(answer, qStep);
        return;
      }

      if (isRunning && text.length === 0 && allAttachments.length === 0 && session) {
        await handleStop();
        return;
      }

      if (!choice || (!text && allAttachments.length === 0)) return;

      const uploaded: Attachment[] = allAttachments
        .map((a) => a.attachment)
        .filter((a): a is Attachment => Boolean(a));

      setIsBusy(true);
      try {
        if (isNewSession) {
          const created = await bridgeSync().rpc(host, "sessions/start", {
            project: projectId,
            checkout,
            agent: choice.agent,
            model: choice.model,
            effort: choice.effort,
            text,
            attachments: uploaded,
          });
          editor?.commands.clearContent();
          setAttachments([]);
          extraAttachments.forEach((a) => onClearExtraAttachments(a.id));
          minoStore.getState().clearDraft(sKey);
          minoStore.getState().navigate({ kind: "session", host, sessionId: created.id });
        } else if (session) {
          await bridgeSync().rpc(host, "sessions/send", {
            id: session.id,
            model: choice.model,
            effort: choice.effort,
            delivery,
            text,
            attachments: uploaded,
          });
          editor?.commands.clearContent();
          setAttachments([]);
          extraAttachments.forEach((a) => onClearExtraAttachments(a.id));
          minoStore.getState().clearDraft(sKey);
          minoStore.getState().setDraftChoice(sKey, null);
          if (delivery === "queue") onToast("Queued after current turn");
        }
      } catch (err) {
        onToast(String(err), undefined, "error");
      } finally {
        setIsBusy(false);
      }
    },
    [
      editor,
      isMessageMode,
      currentQuestion,
      currentPicks,
      qStep,
      giveQuestionAnswer,
      isRunning,
      allAttachments,
      session,
      handleStop,
      choice,
      isNewSession,
      host,
      projectId,
      checkout,
      extraAttachments,
      onClearExtraAttachments,
      sKey,
      onToast,
    ],
  );
  handleSubmitRef.current = handleSubmit;

  const flatModels = useMemo(() => {
    const out: Array<{
      key: string;
      index: number;
      agent: Agent;
      id: string;
      name: string;
      efforts: string[];
      defaultEffort?: string | null;
    }> = [];
    for (const cat of visibleCatalogs) {
      for (const m of cat.models) {
        out.push({
          key: `${cat.agent}:${m.id}`,
          index: out.length,
          agent: cat.agent,
          id: m.id,
          name: m.name,
          efforts: m.efforts,
          defaultEffort: m.default_effort,
        });
      }
    }
    return out;
  }, [visibleCatalogs]);

  const activeModel = choice ? flatModels.find((m) => m.id === choice.model && m.agent === choice.agent) : undefined;
  const hoveredModel = flatModels.find((m) => m.key === hoveredModelKey && m.efforts.length > 1) ?? null;

  const canMention = Boolean(session ? session.project : projectId);
  const canCommand = activeAgentCommands.length > 0;

  return (
    <div
      className="relative w-full z-10"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        if (!isMessageMode) return;
        e.preventDefault();
        const files = [...e.dataTransfer.files];
        if (files.length > 0) void uploadFiles(files);
      }}
    >
      {/* Floating @file / /command Suggestions */}
      {suggestions.length > 0 && (
        <div className="absolute bottom-[calc(100%+8px)] left-0 right-0 max-h-[200px] overflow-y-auto mino-scroll rounded-[10px] p-1 bg-popover border border-border shadow-[0_5px_14px_rgba(0,0,0,0.2)] z-40">
          {suggestions.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onMouseEnter={() => setSuggestionIndex(idx)}
              onClick={() => insertSuggestion(s)}
              className={cn(
                "w-full h-[30px] px-2 rounded-md flex items-center gap-2 text-left text-[14px] transition-colors duration-100 cursor-pointer",
                idx === suggestionIndex ? "bg-accent" : "hover:bg-accent/60",
              )}
            >
              {s.kind !== "command" && (
                <span className="w-4 flex items-center justify-center text-muted-foreground shrink-0">
                  {s.kind === "folder" ? <Folder size={13} /> : <FileText size={13} />}
                </span>
              )}
              <span className="text-foreground truncate shrink-0">{s.label}</span>
              {s.note && <span className="text-muted-foreground text-[13px] truncate">{s.note}</span>}
            </button>
          ))}
        </div>
      )}

      {/* Queued Follow-ups Bar */}
      {session && queued.length > 0 && (
        <div className="mb-2 flex flex-col gap-1">
          {queued.map((q) => (
            <div
              key={q.id}
              data-testid="queued-pill"
              className="px-3 py-1.5 rounded-[10px] bg-card border border-border flex items-center justify-between gap-2 text-[13px]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="px-1.5 py-0.5 rounded-sm bg-muted text-muted-foreground text-[11px] font-medium shrink-0">
                  Queued
                </span>
                <span className="truncate text-foreground">{q.text}</span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    await bridgeSync().rpc(host, "sessions/queue/cancel", { id: session.id, queued_id: q.id });
                    await bridgeSync().rpc(host, "sessions/send", {
                      id: session.id,
                      model: q.model,
                      effort: q.effort,
                      delivery: "steer",
                      text: q.text,
                      attachments: q.attachments,
                    });
                  }}
                  className="px-2 py-0.5 rounded-sm text-[12px] font-medium text-primary hover:bg-accent cursor-pointer"
                >
                  Steer now
                </button>
                <IconButton
                  label="Cancel queued message"
                  side={20}
                  onClick={() => void bridgeSync().rpc(host, "sessions/queue/cancel", { id: session.id, queued_id: q.id })}
                >
                  <X size={11} />
                </IconButton>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Composer Surface (12px radius, card fill, subtle focus border foreground/25) */}
      <div className="rounded-[12px] bg-card border border-input focus-within:border-foreground/25 transition-colors duration-100">
        {/* Multi-Step Question Panel */}
        {openQuestion && currentQuestion && (
          <div data-testid="question-dock" className="max-h-[360px] overflow-y-auto mino-scroll border-b border-border p-2">
            <div className="flex items-start gap-2 p-2 pb-1.5">
              <div className="flex-1 text-[14px] leading-[20px] font-medium text-foreground select-text">
                <InlineRichText text={currentQuestion.text} />
              </div>
              {openQuestion.questions.length > 1 && (
                <div className="flex items-center gap-1.5 text-muted-foreground shrink-0 h-[20px]">
                  {qStep > 0 && (
                    <IconButton
                      label="Previous question"
                      side={24}
                      onClick={() => setQuestionAnswers((prev) => prev.slice(0, qStep - 1))}
                    >
                      <ChevronLeft size={13} />
                    </IconButton>
                  )}
                  <span className="mino-mono text-[13px]">
                    {qStep + 1} / {openQuestion.questions.length}
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-col">
              {currentQuestion.options.map((opt, idx) => {
                const isPicked = currentPicks.includes(opt.label);
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => pickOption(opt.label)}
                    className="w-full px-[6px] py-2 rounded-md flex items-start gap-[10px] text-left hover:bg-muted/70 active:bg-muted transition-colors duration-100 cursor-pointer"
                  >
                    {currentQuestion.is_multiple ? (
                      <span
                        className={cn(
                          "w-[20px] h-[20px] rounded-sm shrink-0 mt-[1px] flex items-center justify-center border",
                          isPicked ? "bg-foreground border-foreground text-background" : "border-input",
                        )}
                      >
                        {isPicked && <Check size={11} strokeWidth={2.8} />}
                      </span>
                    ) : (
                      <span
                        className={cn(
                          "w-[20px] h-[20px] rounded-sm shrink-0 mt-[1px] flex items-center justify-center text-[12px] mino-mono",
                          isPicked ? "bg-foreground text-background" : "bg-muted text-muted-foreground",
                        )}
                      >
                        {idx + 1}
                      </span>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="text-[14px] leading-[20px] text-foreground">{opt.label}</div>
                      {opt.description && (
                        <div className="text-[13px] leading-[19px] text-muted-foreground">{opt.description}</div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Attachments Row */}
        {allAttachments.length > 0 && (
          <div className="px-3 pt-[10px] flex items-center gap-2 overflow-x-auto mino-scroll-none">
            {allAttachments.map((att) => {
              const isImg = Boolean(att.previewUrl || att.mediaType?.startsWith("image/"));
              return (
                <div key={att.id} className="group/att relative shrink-0 pt-1 pr-1" title={att.name}>
                  {isImg ? (
                    <div className="relative w-[44px] h-[44px] rounded-lg overflow-hidden bg-muted flex items-center justify-center">
                      {att.previewUrl && <img src={att.previewUrl} alt={att.name} className="w-full h-full object-cover" />}
                      {att.uploading && (
                        <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
                          <Spinner side={12} />
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="h-[28px] max-w-[180px] px-[10px] rounded-md bg-muted flex items-center gap-[6px]">
                      {att.uploading ? <Spinner side={12} /> : <FileText size={12} className="text-primary shrink-0" />}
                      <span className="text-[12px] text-foreground truncate">{att.name}</span>
                    </div>
                  )}
                  <button
                    type="button"
                    aria-label={`Remove ${att.name}`}
                    onClick={() => {
                      setAttachments((prev) => prev.filter((x) => x.id !== att.id));
                      onClearExtraAttachments(att.id);
                    }}
                    className="absolute -top-0.5 -right-0.5 w-[16px] h-[16px] rounded-full bg-popover border border-border text-foreground flex items-center justify-center opacity-0 group-hover/att:opacity-100 transition-opacity duration-100 cursor-pointer"
                  >
                    <X size={9} strokeWidth={2.5} />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Input Field (16px horizontal, 12px top, 4px bottom) */}
        <div className="px-4 pt-3 pb-1">
          <EditorContent editor={editor} />
        </div>

        {/* 38px Bottom Toolbar */}
        <div className="h-[38px] px-2 flex items-center justify-between gap-1">
          <div className="flex items-center gap-1 min-w-0">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                const files = [...(e.target.files ?? [])];
                if (files.length > 0) void uploadFiles(files);
                e.target.value = "";
              }}
            />

            {isMessageMode ? (
              <>
                <Popover
                  open={plusOpen}
                  onOpenChange={setPlusOpen}
                  side="top"
                  align="start"
                  trigger={
                    <IconButton label="Add attachment, file, or command" side={28} isActive={plusOpen}>
                      <Plus size={14} />
                    </IconButton>
                  }
                >
                  <div className="w-[204px] flex flex-col gap-[1px]">
                    <MenuItem
                      title="Upload files…"
                      icon={<Paperclip size={12.5} className="text-muted-foreground" />}
                      onClick={() => {
                        setPlusOpen(false);
                        fileInputRef.current?.click();
                      }}
                    />
                    {canMention && (
                      <MenuItem
                        title="Mention a file"
                        icon={<FileText size={12.5} className="text-muted-foreground" />}
                        onClick={() => {
                          setPlusOpen(false);
                          if (!editor) return;
                          const text = editor.getText({ blockSeparator: "\n" });
                          const spacer = text.length === 0 || /\s$/.test(text) ? "" : " ";
                          editor.chain().focus("end").insertContent(`${spacer}@`).run();
                        }}
                      />
                    )}
                    {canCommand && (
                      <MenuItem
                        title="Run a command"
                        icon={<Command size={12.5} className="text-muted-foreground" />}
                        onClick={() => {
                          setPlusOpen(false);
                          if (!editor) return;
                          const text = editor.getText({ blockSeparator: "\n" });
                          editor.commands.setContent(text ? `/ ${text}` : "/");
                          editor.commands.focus("start");
                        }}
                      />
                    )}
                  </div>
                </Popover>

                {visibleCatalogs.length > 0 && (
                  <Popover
                    open={modelOpen}
                    onOpenChange={(o) => {
                      setModelOpen(o);
                      if (!o) setHoveredModelKey(null);
                    }}
                    side="top"
                    align="start"
                    hasSurface={false}
                    trigger={
                      <button
                        type="button"
                        data-testid="btn-model-selector"
                        className={cn(
                          "h-[28px] px-[10px] rounded-full inline-flex items-center gap-[6px] text-[14px] leading-[20px] transition-colors duration-100 cursor-pointer",
                          modelOpen ? "bg-accent" : "hover:bg-accent/65 active:bg-accent",
                        )}
                      >
                        {choice && <AgentMark agent={choice.agent} size={14} />}
                        <span className="font-medium text-foreground truncate">
                          {activeModel?.name ?? choice?.model ?? "No model"}
                        </span>
                        {choice?.effort && (
                          <span className="text-muted-foreground truncate">{effortDisplayName(choice.effort)}</span>
                        )}
                        <ChevronDown size={10} strokeWidth={2.2} className="text-muted-foreground shrink-0" />
                      </button>
                    }
                  >
                    <div className="flex items-end" onMouseLeave={() => setHoveredModelKey(null)}>
                      <MenuSurface className="w-[232px]">
                        {flatModels.map((m) => {
                          const isChosen = choice?.agent === m.agent && choice?.model === m.id;
                          const isActive = hoveredModel?.key === m.key;
                          return (
                            <button
                              key={m.key}
                              type="button"
                              onMouseEnter={() => setHoveredModelKey(m.key)}
                              onClick={() => {
                                setChoice(chooseModel(m.agent, m.id, m.efforts, m.defaultEffort, choice?.effort));
                                setModelOpen(false);
                              }}
                              className={cn(
                                "w-full min-h-[29px] px-[9px] rounded-md flex items-center gap-2 text-left text-[14px] transition-colors duration-100 cursor-pointer",
                                isActive ? "bg-accent" : "hover:bg-accent/60",
                              )}
                            >
                              <AgentMark agent={m.agent} size={14} />
                              <span className="text-foreground truncate flex-1">{m.name}</span>
                              {isChosen && <Check size={12} strokeWidth={2.2} className="shrink-0" />}
                              {m.efforts.length > 1 && (
                                <ChevronRight size={11} className="text-muted-foreground shrink-0" />
                              )}
                            </button>
                          );
                        })}
                        {visibleCatalogs
                          .filter((c) => c.error)
                          .map((c) => (
                            <div
                              key={c.agent}
                              title={c.error ?? ""}
                              className="min-h-[26px] px-[9px] flex items-center gap-2 text-[12px] text-muted-foreground opacity-60"
                            >
                              <AgentMark agent={c.agent} size={14} />
                              <span className="truncate">
                                {c.name} — {c.error}
                              </span>
                            </div>
                          ))}
                      </MenuSurface>

                      {hoveredModel && (
                        <div
                          className="pl-[6px]"
                          style={{
                            paddingBottom: Math.max(
                              0,
                              (flatModels.length - 1 - hoveredModel.index) * 30 -
                                Math.max(0, hoveredModel.efforts.length - 1) * 15,
                            ),
                          }}
                        >
                          <MenuSurface className="w-[128px]">
                            {hoveredModel.efforts.map((eff) => {
                              const isChosen =
                                choice?.agent === hoveredModel.agent &&
                                choice?.model === hoveredModel.id &&
                                choice?.effort === eff;
                              return (
                                <MenuItem
                                  key={eff}
                                  title={effortDisplayName(eff)}
                                  isChecked={isChosen}
                                  onClick={() => {
                                    setChoice(
                                      chooseModel(
                                        hoveredModel.agent,
                                        hoveredModel.id,
                                        hoveredModel.efforts,
                                        hoveredModel.defaultEffort,
                                        eff,
                                      ),
                                    );
                                    setModelOpen(false);
                                  }}
                                />
                              );
                            })}
                          </MenuSurface>
                        </div>
                      )}
                    </div>
                  </Popover>
                )}
              </>
            ) : currentQuestion && currentQuestion.options.length > 0 ? (
              <span className="pl-1 text-[12px] text-muted-foreground">
                Press 1–{currentQuestion.options.length} or type your own
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isMessageMode && isRunning && !isEmpty && (
              <button
                type="button"
                data-testid="btn-queue-send"
                onClick={() => void handleSubmit("queue")}
                className="h-[26px] px-2.5 rounded-full text-[12px] text-muted-foreground border border-border hover:bg-accent hover:text-foreground transition-colors duration-100 cursor-pointer"
              >
                Queue ⌥↵
              </button>
            )}

            {isMessageMode && isRunning && !canSend ? (
              <button
                type="button"
                data-testid="btn-send"
                title="Stop (⌘.)"
                aria-label="Stop"
                onClick={() => void handleStop()}
                className="w-[28px] h-[28px] rounded-full bg-foreground text-background hover:bg-foreground/90 active:bg-foreground/80 flex items-center justify-center transition-colors duration-100 cursor-pointer"
              >
                <Square size={10} fill="currentColor" />
              </button>
            ) : (
              <button
                type="button"
                data-testid="btn-send"
                disabled={!canSend}
                title="Send (↩)"
                aria-label="Send"
                onClick={() => void handleSubmit("steer")}
                className={cn(
                  "w-[28px] h-[28px] rounded-full flex items-center justify-center transition-colors duration-100",
                  canSend
                    ? "bg-foreground text-background hover:bg-foreground/90 cursor-pointer"
                    : "bg-muted text-muted-foreground cursor-default",
                )}
              >
                {isBusy ? <Spinner side={12} /> : <ArrowUp size={13} strokeWidth={2.4} />}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function fitEffort(efforts: string[], preferred?: string | null, defaultEffort?: string | null): string | null {
  if (efforts.length === 0) return null;
  const wanted = preferred ?? defaultEffort ?? "high";
  return efforts.includes(wanted) ? wanted : (efforts[efforts.length - 1] ?? null);
}

function chooseModel(
  agent: Agent,
  modelId: string,
  efforts: string[],
  defaultEffort?: string | null,
  preferredEffort?: string | null,
): ModelChoice {
  return { agent, model: modelId, effort: fitEffort(efforts, preferredEffort, defaultEffort) };
}

function resolveStartingChoice(catalogs: AgentCatalog[], last: ModelChoice | null): ModelChoice | null {
  if (last) {
    const known = catalogs.find((c) => c.agent === last.agent)?.models.find((m) => m.id === last.model);
    if (known) return chooseModel(last.agent, known.id, known.efforts, known.default_effort, last.effort);
  }
  const cat = catalogs.find((c) => c.models.length > 0);
  if (!cat) return null;
  const def = cat.models.find((m) => m.is_default) ?? cat.models[0];
  if (!def) return null;
  return chooseModel(cat.agent, def.id, def.efforts, def.default_effort, null);
}
