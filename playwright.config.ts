import { defineConfig } from '@playwright/test';
// 'chrome' (default, system Chrome) | 'chromium' (Playwright bundled, used by CI) | 'webkit'
const target = process.env.PIGGY_TEST_BROWSER;
const webkit = target === 'webkit';
const bundled = target === 'chromium';

export default defineConfig({
  testDir: './tests/browser',
  fullyParallel:false,
  workers:1,
  timeout:40_000,
  use:{
    browserName: webkit ? 'webkit' : 'chromium', channel: webkit || bundled ? undefined : 'chrome',
    headless:true,
    baseURL:'http://localhost:4177/piggymiCannon/',
    viewport:{width:1194,height:834},
    isMobile:true,
    hasTouch:true,
    serviceWorkers:'allow',
    trace:'retain-on-failure',
  },
  webServer:{
    command:'npm run preview:pages',
    url:'http://localhost:4177/piggymiCannon/',
    reuseExistingServer:!process.env.CI,
  },
});
