/// <reference types="vite/client" />

declare module 'virtual:source-archive' {
  const sourceFiles: Record<string, string>;
  export default sourceFiles;
}
