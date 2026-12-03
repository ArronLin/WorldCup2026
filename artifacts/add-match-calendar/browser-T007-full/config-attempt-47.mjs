import base from "file:///D:/GitHub/WorldCup2026/playwright.config.js";
export default { ...base, testDir: "D:\\GitHub\\WorldCup2026\\e2e", webServer: undefined, use: { ...base.use, baseURL: "http://127.0.0.1:14801" } };
