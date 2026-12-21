// Files imported as text with Vite's ?raw (the Arduino sketches shown in the Guide)
declare module '*?raw' {
  const text: string;
  export default text;
}
