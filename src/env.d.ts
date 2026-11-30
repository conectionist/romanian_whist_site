/// <reference types="astro/client" />

declare module "virtual:language-script" {
  /** The language script's address under the site's base path, with no leading slash. */
  export const languageScriptPath: string;
}

interface ImportMetaEnv {
  readonly SITE_COMMIT: string;
  readonly SITE_VERSION: string;
}
