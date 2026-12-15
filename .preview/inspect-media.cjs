const { chromium } = require('C:/Users/Nikko Calumpiano/AppData/Local/npm-cache/_npx/e41f203b7505f1fb/node_modules/playwright-core');
const fs = require('fs');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--allow-file-access-from-files'],executablePath:'C:/Users/Nikko Calumpiano/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe'});
 const page=await browser.newPage();
 await page.goto('file:///C:/xampp/htdocs/jewel/media/Video.mp4');
 const data=await page.evaluate(async()=>{
  const v=document.querySelector('video');
  if(!v) throw new Error('No video element');
  if(v.readyState<2) await new Promise((res,rej)=>{v.addEventListener('loadeddata',res,{once:true});v.addEventListener('error',()=>rej(new Error('Video error '+v.error?.message)),{once:true});setTimeout(()=>rej(new Error('Timeout')),20000)});
  v.pause();v.currentTime=0;
  await new Promise(resolve=>setTimeout(resolve,250));
  const canvas=document.createElement('canvas');canvas.width=v.videoWidth;canvas.height=v.videoHeight;
  canvas.getContext('2d').drawImage(v,0,0);
  return {duration:v.duration,width:v.videoWidth,height:v.videoHeight,src:v.currentSrc,png:canvas.toDataURL('image/png')};
 });
 fs.writeFileSync('.preview/video-first-frame.png',Buffer.from(data.png.split(',')[1],'base64'));
 delete data.png; console.log(JSON.stringify(data));
 const finalPng=await page.evaluate(async()=>{
  const v=document.querySelector('video');v.currentTime=v.duration-.1;
  await new Promise(resolve=>v.addEventListener('seeked',resolve,{once:true}));
  const c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;
  c.getContext('2d').drawImage(v,0,0);return c.toDataURL('image/png');
 });
 fs.writeFileSync('.preview/video-final-frame.png',Buffer.from(finalPng.split(',')[1],'base64'));
 await browser.close();
})();
