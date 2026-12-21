import React from 'react';

export const ChatFileActionContext = React.createContext<((path: string) => void) | null>(null);

export function isLocalPath(path: string) {
  return Boolean(path.trim()) && !/^\s*(?:[/\\]{2}|[a-z][a-z\d+.-]+:)/i.test(path);
}
