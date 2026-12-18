export type SettingsSystem = {
  startDaemon: () => Promise<void>;
  restartDaemon: () => Promise<void>;
  showLogs: () => Promise<void>;
};
