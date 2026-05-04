const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  
  const logs = [];
  page.on('console', msg => {
    const text = msg.text();
    if (text.includes('POINT:')) {
      logs.push(text);
    }
  });

  await page.goto('http://localhost:3000');
  await page.waitForTimeout(2000);
  
  console.log('Running seq...');
  await page.evaluate(() => fetch('http://localhost:8765/workload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'seq' }) }));
  await page.waitForTimeout(6000);

  console.log('Running rand...');
  await page.evaluate(() => fetch('http://localhost:8765/workload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'rand' }) }));
  await page.waitForTimeout(6000);

  console.log('Running mix...');
  await page.evaluate(() => fetch('http://localhost:8765/workload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'mix' }) }));
  await page.waitForTimeout(6000);

  console.log('Running extreme...');
  await page.evaluate(() => fetch('http://localhost:8765/workload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'extreme' }) }));
  await page.waitForTimeout(8000);

  await page.screenshot({ path: 'C:/Users/RONIT/.gemini/antigravity/brain/6d159e5a-2aff-4668-bab9-b7f04dfff48c/final_proof.png', timeout: 60000, animations: 'disabled' });
  
  console.log('Captured ' + logs.length + ' points.');
  console.log('First 20 logs:');
  console.log(logs.slice(0, 20).join('\n'));
  
  await browser.close();
})();
