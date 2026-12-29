// Files imported as text with Vite's ?raw (the Arduino sketches shown in the Guide)
declare module '*?raw' {
  const text: string;
  export default text;
}

// Vite's import.meta.glob (the guide's pictures)
interface ImportMeta {
  glob<T>(pattern: string, options: { eager: true; import: 'default'; query: string }): Record<string, T>;
}
