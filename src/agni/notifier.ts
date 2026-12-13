/**
 * Chime + desktop notice.
 *
 * Browsers only allow audio after a gesture, so the clip is primed muted on the
 * first press; a failed clip falls back to a synthesised two-note chime (which
 * matters in an Android WebView, where the media element is often refused).
 */

export interface Notifier {
  prime(): void;
  chime(): void;
  show(title: string, body: string): void;
}

export function createNotifier(apiOrigin: string): Notifier {
  let ready = false;
  let sound: HTMLAudioElement | null = null;
  let context: AudioContext | null = null;

  function requestPermission() {
    try {
      if ("Notification" in window && Notification.permission === "default") {
        void Notification.requestPermission();
      }
    } catch {
      /* a denied notice is not an error */
    }
  }

  function synth() {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return;
    if (!context) context = new Ctor();
    const now = context.currentTime;
    const notes: Array<[number, number]> = [
      [880, 0],
      [1174.66, 0.11],
    ];
    for (const [frequency, offset] of notes) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, now + offset);
      gain.gain.linearRampToValueAtTime(0.24, now + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.2);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(now + offset);
      oscillator.stop(now + offset + 0.22);
    }
  }

  return {
    prime() {
      if (ready) return;
      ready = true;
      requestPermission();

      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (Ctor && !context) context = new Ctor();
      if (context && context.state === "suspended") void context.resume();

      try {
        sound = new Audio(`${apiOrigin}/sounds/support-chime.mp3?v=2`);
        sound.preload = "auto";
        // A silent play inside the gesture buys the real one later.
        sound.muted = true;
        sound
          .play()
          .then(() => {
            if (!sound) return;
            sound.pause();
            sound.currentTime = 0;
            sound.muted = false;
          })
          .catch(() => {
            if (sound) sound.muted = false;
          });
      } catch {
        sound = null;
      }
    },

    chime() {
      if (!ready) return;
      if (!sound) {
        synth();
        return;
      }
      try {
        sound.muted = false;
        sound.currentTime = 0;
        sound.play().catch(synth);
      } catch {
        synth();
      }
    },

    show(title, body) {
      try {
        if (!("Notification" in window)) return;
        if (Notification.permission !== "granted") return;
        const notice = new Notification(title, {
          body,
          tag: "agni-support",
          renotify: true,
        } as NotificationOptions);
        notice.onclick = () => {
          try {
            window.focus();
            notice.close();
          } catch {
            /* the tab is gone */
          }
        };
      } catch {
        /* desktop notices are optional */
      }
    },
  };
}
