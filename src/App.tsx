import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { ChatHeader } from "./components/ChatHeader";
import { Rating } from "./components/Rating";
import { Composer } from "./components/Composer";
import { Thread } from "./components/Thread";
import DebugPanel, { debug } from "./DebugPanel";
import { OutdatedBanner } from "./OutdatedBanner";
import { createClient } from "./agni/api";
import { CHAT_COPY } from "./agni/config";
import { resolveIdentity, type Identity } from "./agni/identity";
import { fetchDeposits, fetchTransactions } from "./agni/resellerApi";
import { PREFILL_DRAFT } from "./agni/prefill";
import { useChat } from "./agni/useChat";
import { useLinkInterceptor } from "./agni/useLinkInterceptor";
import {
  BRAND_APK_NAME,
  applyBrandTheme,
  detectBrand,
  type BrandKey,
} from "./brand";

export default function App() {
  const [brand] = useState<BrandKey>(() => detectBrand());
  const [faqOpen, setFaqOpen] = useState(false);
  const client = useMemo(() => createClient(brand), [brand]);
  const identity = useMemo(() => resolveIdentity(brand), [brand]);
  const title = BRAND_APK_NAME[brand];

  /**
   * The same promise the chat boots from, mirrored into state: the quick
   * replies need the reseller code as a *value* to build their message.
   */
  const [me, setMe] = useState<Identity | null>(null);

  useEffect(() => {
    let live = true;
    identity.then(
      (value) => {
        if (live) setMe(value);
      },
      () => {
        if (live) setMe(null);
      },
    );
    return () => {
      live = false;
    };
  }, [identity]);

  const quickReplies = useMemo(
    () => ({
      code: me?.profile?.kode || me?.name || null,
      loadTransactions: () => fetchTransactions(brand),
      loadDeposits: () => fetchDeposits(brand),
    }),
    [brand, me],
  );

  useLayoutEffect(() => {
    applyBrandTheme(brand);
    document.documentElement.lang = "id";
  }, [brand]);

  const chat = useChat(client, brand, identity, title);
  /** The chip only exists once there is real history to keep out of the way. */
  const showFaqChip =
    chat.started && chat.historyLoaded && chat.messages.length > 0;
  const sendMessage = chat.send;
  useLinkInterceptor();

  /** The desk's avatar path is origin-relative; the image needs it absolute. */
  const agentAvatar = useMemo(() => {
    const path = chat.agent?.avatar_url;
    return path ? client.absoluteURL(path) || null : null;
  }, [chat.agent?.avatar_url, client]);

  /**
   * The documented push surface, kept for host code that used to talk to the
   * hosted widget. Identity is not settable from here: on this build it comes
   * from the decrypted Authorization header, once, before the session opens.
   */
  useEffect(() => {
    const queued = Array.isArray(window.$agni) ? window.$agni : [];
    const push = (entry: unknown) => {
      if (!Array.isArray(entry)) return;
      const [verb, payload] = entry;
      if (verb === "message" && typeof payload === "string" && payload.trim()) {
        void sendMessage(payload);
        return;
      }
      if (verb === "identify") {
        debug(
          "[agni-identify] ignored — identity comes from the Authorization header",
          payload,
        );
      }
    };
    window.$agni = { push } as unknown as never[];
    for (const entry of queued) push(entry);
  }, [sendMessage]);

  return (
    <div className="chat-app">
      <OutdatedBanner brand={brand} />

      <ChatHeader
        title={title}
        subtitle={CHAT_COPY.subtitle}
        agent={chat.agent}
        agentAvatar={agentAvatar}
      />

      <Thread
        client={client}
        chat={chat}
        faqOpen={faqOpen}
        onFaqInteract={() => setFaqOpen(true)}
        greeting={CHAT_COPY.greeting}
        intro={CHAT_COPY.intro}
        retryLabel={CHAT_COPY.retry}
      />

      <Rating
        conversation={chat.conversation}
        rated={chat.rated}
        busy={chat.ratingBusy}
        onRate={(score) => void chat.rate(score)}
      />

      {chat.error && (
        <p className="error" role="alert" onClick={chat.dismissError}>
          {chat.error}
        </p>
      )}

      <Composer
        placeholder={CHAT_COPY.placeholder}
        initialDraft={PREFILL_DRAFT}
        busy={chat.uploading || chat.sending}
        hidden={!chat.started}
        quickReplies={quickReplies}
        faq={{
          visible: showFaqChip,
          open: faqOpen,
          onToggle: () => setFaqOpen((value) => !value),
        }}
        onSend={chat.send}
        onAttach={chat.attach}
        onTyping={chat.typing}
      />

      <DebugPanel />
    </div>
  );
}
