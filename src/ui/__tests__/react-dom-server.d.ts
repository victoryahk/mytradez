declare module 'react-dom/server' {
  import { ReactElement } from 'react';

  export function renderToStaticMarkup(element: ReactElement): string;
}
