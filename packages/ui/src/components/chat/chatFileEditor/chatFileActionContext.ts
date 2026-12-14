import React from 'react';

export const ChatFileActionContext = React.createContext<((path: string) => void) | null>(null);
