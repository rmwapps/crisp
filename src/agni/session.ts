import {
  fallbackPhone,
  needsRenewal,
  visitorTag,
  type SentSnapshot,
  type SessionInput,
} from "./api";
import type { Identity } from "./identity";
import { profileForDesk } from "../reseller";
import { BRAND_APK_NAME, type BrandKey } from "../brand";

export interface SessionPlan {
  payload: SessionInput;
  /**
   * Send the payload even though a session already exists.
   *
   * `POST /support/session` is an upsert — `custom_data` merges key by key and
   * the desk continues the visitor's newest conversation, resolved ones
   * included — so this is how a conversation created before the profile
   * existed, or before the reseller changed tier, gets the new values. It does
   * not open a second conversation.
   */
  renew: boolean;
}

/**
 * Everything the boot has to decide before it talks to Agni, kept pure so the
 * rules can be read and tested without a browser.
 *
 * Three server behaviours drive it:
 *  - an absent `name` is stored as "Visitor", wiping a real one. The last name
 *    we sent is therefore the fallback, and only a visitor who never had a name
 *    gets the `Visitor NNNN` tag;
 *  - `phone` is the dedupe key and keeps its first value, so it must never
 *    change for a visitor — the stored one wins over a recomputed one;
 *  - every POST mints a session and writes an audit row, so `renew` stays false
 *    unless the payload actually says something new. A missing profile is not
 *    new: the server merges, so keys we stop sending are left untouched.
 */
export function planSession(args: {
  resolved: Identity;
  /** What the last successful POST carried, or null on a first visit. */
  remembered: SentSnapshot | null;
  visitor: string;
  brand: BrandKey;
}): SessionPlan {
  const { resolved, remembered, visitor, brand } = args;

  const name =
    resolved.name ?? remembered?.name ?? `Visitor ${visitorTag(visitor)}`;
  const phone = remembered?.phone || fallbackPhone(visitor);

  const customData = {
    apk: BRAND_APK_NAME[brand],
    brand,
    ...(resolved.name ? { idmember: resolved.name } : {}),
    ...profileForDesk(resolved.profile),
  };

  return {
    payload: {
      name,
      phone,
      email: null,
      avatar: null,
      customData,
      visitor,
    },
    renew: needsRenewal(remembered, { name, phone, customData }),
  };
}
