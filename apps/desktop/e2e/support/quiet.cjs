const { app, BrowserWindow, Notification } = require("electron");

if (process.platform === "darwin") app.setActivationPolicy("accessory");

BrowserWindow.prototype.show = function () {
  this.setOpacity(0);
  this.setIgnoreMouseEvents(true);
  this.showInactive();
};
BrowserWindow.prototype.focus = () => {};
Notification.prototype.show = () => {};
