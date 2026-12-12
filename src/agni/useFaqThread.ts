import { useCallback, useRef, useState } from "react";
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
  ask(entry: FaqEntry): void;
  refresh(): void;
}

interface State {
  batch: FaqEntry[];
  asked: string[];
  messages: FaqMessage[];
}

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
  const nextId = useRef(2);
  const clock = useRef(Date.now());

  const stamp = () => {
    clock.current = Math.max(Date.now(), clock.current + 1);
    return clock.current;
  };

  const makeId = () => {
    nextId.current += 1;
    return `faq-${nextId.current}`;
  };

  const ask = useCallback((entry: FaqEntry) => {
    const questionAt = stamp();
    const answerAt = questionAt + 1;
    const menuAt = answerAt + 1;
    clock.current = menuAt;

    const questionId = makeId();
    const answerId = makeId();
    const menuId = makeId();

    setState((current) => {
      // A double tap before the menu disappears must not answer twice.
      if (current.asked.includes(entry.question)) return current;

      const asked = [...current.asked, entry.question];
      const remaining = current.batch.filter(
        (item) => !asked.includes(item.question),
      );

      // The previous prompt has served its purpose: drop it, keep the greeting
      // and every Q&A already in the transcript.
      const messages = current.messages.filter((message) => !message.menu);
      messages.push({
        id: questionId,
        out: true,
        body: entry.question,
        at: questionAt,
      });
      messages.push({
        id: answerId,
        out: false,
        body: entry.answer,
        at: answerAt,
      });
      messages.push({
        id: menuId,
        out: false,
        body: remaining.length > 0 ? FAQ_COPY.menuMore : FAQ_COPY.empty,
        at: menuAt,
        menu: true,
        options: remaining.length > 0 ? remaining : undefined,
      });

      return { batch: current.batch, asked, messages };
    });
  }, []);

  const refresh = useCallback(() => {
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

  return { messages: state.messages, ask, refresh };
}
