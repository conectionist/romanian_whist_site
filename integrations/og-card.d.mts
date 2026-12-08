export const CARDS: { pattern: string; entrypoint: string }[];
export default function ogCard(): {
  name: string;
  hooks: { "astro:config:setup": (options: { command: string; injectRoute: (route: { pattern: string; entrypoint: string }) => void }) => void };
};
