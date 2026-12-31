// Run from the repository root with Node.js, Playwright and Chrome.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs/promises');

(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
      window.sent = [];
      const device = {
        vendorId: 0x05ac, productId: 0x024f, productName: 'USB DEVICE',
        collections: [{usagePage:1,usage:6,featureReports:[{reportId:0,items:[{reportSize:8,reportCount:64}]}]}],
        open(){this.opened=true}, close(){this.opened=false},
        sendFeatureReport(id,b){window.sent.push([...b])},
        receiveFeatureReport(){const reply=new DataView(new ArrayBuffer(64));reply.setUint8(3,1);return reply}
      };
      Object.defineProperty(navigator,'hid',{value:{
        getDevices:async()=>[],requestDevice:async()=>[device],addEventListener(){}
      }});
    });
    await page.goto(pathToFileURL(path.resolve('index.html')).href);
    const click = id => page.click('#'+id);
    const check = expr => page.evaluate(expr);
    assert.equal(await page.locator('.key').count(),66);
    await page.dragAndDrop('#k118','#k119');
    assert.equal(await check('map[119]'),75);
    await page.keyboard.press('Control+z');
    assert.deepEqual(await check('map'),{});
    await page.keyboard.press('Control+Shift+z');
    await click('profiles');
    await page.fill('#pname','Работа');
    await click('padd');
    await click('pclose');
    await click('undoKey');
    await click('profiles');
    const [download] = await Promise.all([page.waitForEvent('download'),click('backupAll')]);
    const file = JSON.parse(await fs.readFile(await download.path(),'utf8'));
    assert.equal(file.profiles[0].name,'Работа');
    assert.equal(file.profiles[0].map[119],75);
    assert.deepEqual(file.current.map,{});
    const upload = data => page.setInputFiles('#libraryFile',{
      name:'library.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))
    });
    const broken = structuredClone(file);
    broken.profiles.push({...file.current,map:{96:4}});
    await upload(broken);
    await page.waitForFunction(()=>document.querySelector('#pstatus').textContent.includes('Не удалось'));
    assert.equal(await check('library.length'),1);
    file.current.name='Работа';
    await upload(file);
    await page.waitForSelector('#acceptImport');
    assert.equal(await check('library.length'),1);
    await click('cancelImport');
    assert.equal(await check('library.length'),1);
    await upload(file);
    await click('acceptImport');
    assert.deepEqual(await check('library.map(p=>p.name)'),['Работа','Работа (2)']);
    await upload(file);
    await page.waitForFunction(()=>document.querySelector('#pstatus').textContent.includes('уже есть'));
    assert.deepEqual(await check('map'),{});
    assert.equal(await check('sent.length'),0);
    await page.reload();
    assert.equal(await check('library.length'),2);
    await check('saved={time:Date.now(),map:{118:74}}');
    await click('connect');
    await click('apply');
    assert.match(await page.textContent('#summary'),/Home → PgUp \(сброс\)/);
    await click('cancel');
    assert.equal(await check('sent.length'),0);
    assert.deepEqual(errors,[]);
    console.log('PASS: layout, history, library import/export, comparison, no writes');
  } finally { await browser.close() }
})().catch(err=>{console.error(err);process.exitCode=1});
