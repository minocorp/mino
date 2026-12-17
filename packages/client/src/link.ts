export type LinkHandlers = {
  onLine: (line: string) => void;
  onClosed: (reason: string) => void;
};

export type Link = {
  send: (line: string) => Promise<void>;
  close: () => void;
};

export type OpenLink = (endpoint: string, handlers: LinkHandlers) => Promise<Link>;
