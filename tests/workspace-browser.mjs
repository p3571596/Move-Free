import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright';
const out=process.env.WORKSPACE_OUTPUT||'work/workspace-results';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});const results=[];
try {for(const width of [1440,390]){
 const page=await browser.newPage({viewport:{width,height:950}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:3117/workspace-preview');await page.getByRole('heading',{name:'Clinical summary',exact:true}).waitFor();
 assert.equal(await page.locator('video,iframe').count(),0);
 await page.getByText('Why this recommendation?',{exact:true}).click();await page.getByRole('heading',{name:'Supporting evidence and progression criteria'}).waitFor();
 await page.getByText('Why this recommendation?',{exact:true}).click();
 await page.getByPlaceholder('Draft retained when switching categories').fill('Synthetic retained review');
 const nav=page.getByRole('navigation',{name:'Patient workspace tabs'});
 await page.screenshot({path:`${out}/summary-${width}.png`,fullPage:true});
 await nav.getByRole('link',{name:'Progress',exact:true}).click();await page.getByRole('heading',{name:'Goal and function progress'}).waitFor();assert.equal(await page.getByRole('heading',{name:'Clinical summary',exact:true}).count(),0);
 await page.screenshot({path:`${out}/progress-${width}.png`,fullPage:true});
 await nav.getByRole('link',{name:'Patient Log',exact:true}).click();await page.locator('select').selectOption('videos');assert.equal(await page.locator('.list-item').count(),1);await page.getByText('Sit to stand · Movement video awaiting review',{exact:true}).click();await page.getByText('Synthetic video placeholder.',{exact:false}).waitFor();
 await page.screenshot({path:`${out}/log-${width}.png`,fullPage:true});
 await nav.getByRole('link',{name:'Program',exact:true}).click();await page.getByRole('button',{name:'Modify Program',exact:true}).click();await page.getByLabel('Repetitions min',{exact:true}).fill('9');
 await page.screenshot({path:`${out}/program-${width}.png`,fullPage:true});
 await nav.getByRole('link',{name:'Summary',exact:true}).click();assert.equal(await page.getByPlaceholder('Draft retained when switching categories').inputValue(),'Synthetic retained review');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(errors,[]);
 await page.addScriptTag({path:'node_modules/axe-core/axe.min.js'});const a=await page.evaluate(async()=>await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}}));fs.writeFileSync(`${out}/axe-${width}.json`,JSON.stringify(a.violations,null,2));assert.deepEqual(a.violations.map(v=>v.id),[]);
 results.push({width,checks:['four-category navigation','disclosure','review draft retention','video filter and detail','range editor','no eager media','no horizontal overflow','no runtime errors','axe WCAG A/AA']});await page.close();
}fs.writeFileSync(`${out}/browser-results.json`,JSON.stringify(results,null,2));}finally{await browser.close();}
