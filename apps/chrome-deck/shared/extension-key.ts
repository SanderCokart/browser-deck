/**
 * The Chrome Web Store's public key for this extension. As the manifest `key` it
 * gives every build the store's id, `CHROME_DECK_EXTENSION_ID`, from any folder; the
 * MCP server and the host helper know Chrome Deck by that id. Changing it changes
 * the id: Chrome then starts an empty Deck without shortcuts.
 */
export const STORE_PUBLIC_KEY =
  "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAxUhBjWfz1uFOEwmASGODN7EGLzclMSGCix2sjX8Pi7JcYh2BMwWssBPHjyxAup8sMCcKi3lze33unMmKzvWzJzz6jIcYC0BI5YngYeqz9rSm0DMV6cL+5cfD70WfgC/Pxw9By34fNNqn51XsBeC7cBWiKg9H6cAcp5B0GBZGsSNWPtu+GgB7wpGWEGq0gPi99ptEJE1MGCzZi+AlJaiEBtq06pY+zixmXNQwh/LrV4cAlC4SU1lpBXQX5yEPk79RN4YVcN0qGMawgmIg+eaTR6YClmjhK50zaF7iZDvI6/fow6jDrg7C6GIC45zUl5C6lUXLTzuzMVztbi8Ml2zrcwIDAQAB";
