import { useCallback, useEffect, useRef, useState } from "react";
import {
  FAQ_BATCH_SIZE,
  FAQ_COPY,
  pickFaqQuestions,
  type FaqEntry,
} from "../faq";

/**
 * The FAQ bot's side of the conversation.
 *
 * These messages are local, not Agni rows: tapping a question never posts to
 * the desk. They carry their own `at` so Thread can merge them into the same
 * timeline as the operator's replies — a question asked now belongs below an
 * answer received a minute ago, and above one that arrives a minute later.
 */
export interface FaqMessage {
  id: string;
  out: boolean;
  body: string;
  at: number;
  /** A bot prompt with question buttons; replaced by the next prompt. */
  menu?: boolean;
  options?: readonly FaqEntry[];
}

export interface FaqThread {
  messages: FaqMessage[];
  /** True between tapping a question and the answer landing. */
  typing: boolean;
  ask(entry: FaqEntry): void;
  refresh(): void;
}

interface State {
  batch: FaqEntry[];
  asked: string[];
  messages: FaqMessage[];
}

/** Long enough to read as a reply, short enough to stay snappy. */
const REPLY_MS = 900;

/** Monotonic local clock: two taps in one millisecond still keep their order. */
export function useFaqThread(): FaqThread {
  const [state, setState] = useState<State>(() => {
    const batch = pickFaqQuestions(FAQ_BATCH_SIZE);
    const at = Date.now();
    return {
      batch,
      asked: [],
      messages: [
        { id: "faq-greeting", out: false, body: FAQ_COPY.greeting, at },
        {
          id: "faq-menu-1",
          out: false,
          body: FAQ_COPY.menuFirst,
          at: at + 1,
          menu: true,
          options: batch,
        },
      ],
    };
  });
  const [typing, setTyping] = useState(false);
  const nextId = useRef(2);
  const clock = useRef(Date.now());
  const busy = useRef(false);
  const replyTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (replyTimer.current !== null) window.clearTimeout(replyTimer.current);
    },
    [],
  );

  const stamp = () => {
    clock.current = Math.max(Date.now(), clock.current + 1);
    return clock.current;
  };

  const makeId = () => {
    nextId.current += 1;
    return `faq-${nextId.current}`;
  };

  const ask = useCallback((entry: FaqEntry) => {
    if (busy.current) return;
    busy.current = true;

    const questionAt = stamp();
    const questionId = makeId();

    // Send first: the question bubble and the typing dots land together.
    setState((current) => {
      const messages = current.messages.filter((message) => !message.menu);
      messages.push({
        id: questionId,
        out: true,
        body: entry.question,
        at: questionAt,
      });
      return {
        batch: current.batch,
        asked: current.asked.includes(entry.question)
          ? current.asked
          : [...current.asked, entry.question],
        messages,
      };
    });
    setTyping(true);

    replyTimer.current = window.setTimeout(() => {
      const answerAt = stamp();
      const menuAt = answerAt + 1;
      clock.current = menuAt;
      const answerId = makeId();
      const menuId = makeId();

      setState((current) => {
        const remaining = current.batch.filter(
          (item) => !current.asked.includes(item.question),
        );
        const messages = [
          ...current.messages,
          {
            id: answerId,
            out: false,
            body: entry.answer,
            at: answerAt,
          },
        ];
        messages.push({
          id: menuId,
          out: false,
          body: remaining.length > 0 ? FAQ_COPY.menuMore : FAQ_COPY.empty,
          at: menuAt,
          menu: true,
          options: remaining.length > 0 ? remaining : undefined,
        });
        return { ...current, messages };
      });

      setTyping(false);
      busy.current = false;
      replyTimer.current = null;
    }, REPLY_MS);
  }, []);

  const refresh = useCallback(() => {
    if (busy.current) return;
    const at = stamp();
    const menuId = makeId();

    setState((current) => {
      const batch = pickFaqQuestions(
        FAQ_BATCH_SIZE,
        current.batch.map((entry) => entry.question),
      );
      const messages = current.messages.filter((message) => !message.menu);
      messages.push({
        id: menuId,
        out: false,
        body: FAQ_COPY.menuFirst,
        at,
        menu: true,
        options: batch,
      });
      return { batch, asked: [], messages };
    });
  }, []);

  return { messages: state.messages, typing, ask, refresh };
}
