/* eslint-disable @typescript-eslint/no-explicit-any */

export {};

declare global {
  interface CrispRuntimeConfig {
    auth?: string | null;
    brand?: string;
    websiteId?: string;
    injectedByMiddleware?: boolean;
    privateKeyEnvName?: string;
    hasPrivateKeyBlob?: boolean;
    privateKeyBlob?: string;
  }

  interface Window {
    /** Injected by Vercel Edge Middleware from the Authorization header */
    __CRISP_AUTH?: string;
    __CRISP_CONFIG?: CrispRuntimeConfig;

    /** Agni's documented push surface */
    $agni: any;
  }
}
