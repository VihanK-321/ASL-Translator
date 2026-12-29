// Vite's import.meta.glob (the guide's pictures)
interface ImportMeta {
  glob<T>(pattern: string, options: { eager: true; import: 'default'; query: string }): Record<string, T>;
}
