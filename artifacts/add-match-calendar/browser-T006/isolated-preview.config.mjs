import base from "../../../playwright.config.js"; export default { ...base, testDir: "../../../e2e", webServer: undefined, use: { ...base.use, baseURL: process.env.T006_PREVIEW_URL } };
