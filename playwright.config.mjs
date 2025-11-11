// playwright.config.mjs
export default {
  use: {
    viewport: { width: 1366, height: 900 },
    ignoreHTTPSErrors: true
  },
  timeout: 120000
};
