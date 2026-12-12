import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({viewport:{width:1040,height:650}})
 page.setDefaultTimeout(30000)
 await page.addInitScript(()=>localStorage.setItem('brisa-pulse-v2',JSON.stringify([2,0,4,[0]])))
 await page.goto(process.env.GAME_URL||'http://localhost:5173/')
 await page.waitForFunction(()=>document.querySelector('#danger').textContent.includes('2 m'))
 if(process.env.SHOT)await page.screenshot({path:process.env.SHOT})
 await page.keyboard.press('Space')
 await page.waitForFunction(()=>document.querySelector('#danger').textContent.includes('Atordit'))
 await page.waitForSelector('#panel[open]')
 assert.match(await page.innerText('#panel'),/atrapat/)
 await page.click('#resume')
 await page.click('#map')
 assert.match(await page.innerText('#panel'),/1\/4/)
 assert.match(await page.innerText('#task'),/03/)
 console.log('Chase, pulse, capture and checkpoint passed')
}finally{await browser.close()}
