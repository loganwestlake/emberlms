// Demo stand-in for firebase-app: no network, nothing leaves the browser.
export function initializeApp(cfg, name = '[DEFAULT]') { return { name, options: cfg }; }
