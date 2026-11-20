/// <reference types="vite/client" />

declare module "*&as=srcset" {
  const srcset: string;
  export default srcset;
}

declare module "*&as=url" {
  const src: string;
  export default src;
}
