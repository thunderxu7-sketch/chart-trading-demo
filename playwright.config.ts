import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir:'./tests/e2e',fullyParallel:false,workers:1,timeout:45000,
  use:{baseURL:process.env.TEST_BASE_URL || 'http://127.0.0.1:3000',browserName:'chromium',viewport:{width:1440,height:1050},trace:'retain-on-failure',screenshot:'only-on-failure'},
  reporter:'list',outputDir:'test-results'
});
