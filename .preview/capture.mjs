import { chromium } from 'playwright';
const browser = await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
for (const [name,width,height] of [['desktop',1440,1000],['mobile',390,844]]) {
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
  page.on('pageerror',error=>console.log(name,'ERROR',error.message));
  await page.goto('http://127.0.0.1:9292/?demo=1');
  await page.waitForTimeout(1200);
  await page.screenshot({path:`.preview/${name}-homepage.png`,fullPage:true});
  await page.screenshot({path:`.preview/${name}-opening.png`});
  console.log(name,await page.evaluate(()=>({title:document.title,width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth,hero:document.querySelector('.m7-hero').getBoundingClientRect().toJSON(),src:document.querySelector('video').getAttribute('src'),time:document.querySelector('video').currentTime,ready:document.querySelector('video').readyState,cards:document.querySelectorAll('.m7-product-card').length})));
  await page.close();
}
await browser.close();
