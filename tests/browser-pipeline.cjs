/* Real extension/Chromium integration with a local, deterministic mock LLM. */
const assert=require("node:assert/strict"),http=require("node:http"),path=require("node:path"),fs=require("node:fs/promises"),os=require("node:os");
const {chromium}=require("playwright");
(async()=>{
 const pageHtml='<!doctype html><html lang="vi"><meta charset="utf-8"><p id="first">Sinh viên</p><p id="second">cà phê</p></html>';
 let release,requests=0,mode="stream";const gate=new Promise(r=>release=r);
 const server=http.createServer(async(req,res)=>{
  try{
   if(req.method==="GET"){res.writeHead(200,{"content-type":"text/html; charset=utf-8"});res.end(pageHtml);return}
   if(req.url!=="/v1/chat/completions"){res.writeHead(404).end();return}
   const chunks=[];for await(const c of req)chunks.push(c);const body=JSON.parse(Buffer.concat(chunks).toString());requests++;
   const items=JSON.parse(body.messages[1].content).items;
   const rows=items.map(i=>({id:i.id,annotations:[{surface:i.text,occurrence:1,kind:i.text==="Sinh viên"?"han":"loan",annotation:i.text==="Sinh viên"?"生員":"café",status:"known"}]}));
   assert.equal(items.length,2);
   if(mode==="stream"){
    assert.equal(body.stream,true);res.writeHead(200,{"content-type":"text/event-stream","cache-control":"no-cache","connection":"keep-alive"});
    const packet=(content,finish_reason)=>"data: "+JSON.stringify({choices:[{index:0,delta:{content},...(finish_reason?{finish_reason}:{})}]})+"\n\n";
    res.write(packet('{"items":['+JSON.stringify(rows[0])));
    await gate;res.end(packet(","+JSON.stringify(rows[1])+"]}","stop")+"data: [DONE]\n\n");
   }else{assert.equal(body.stream,false);res.writeHead(200,{"content-type":"application/json"});res.end(JSON.stringify({choices:[{index:0,message:{content:JSON.stringify({items:rows})},finish_reason:"stop"}]}))}
  }catch(e){console.error("mock API",e);res.destroy(e)}
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 const origin="http://127.0.0.1:"+server.address().port,dir=await fs.mkdtemp(path.join(os.tmpdir(),"va-chromium-")),extension=path.resolve(__dirname,"..");
 let context;
 try{
  context=await chromium.launchPersistentContext(dir,{channel:"chromium",headless:true,args:["--disable-extensions-except="+extension,"--load-extension="+extension,"--no-sandbox"]});
  const sw=context.serviceWorkers()[0]||await context.waitForEvent("serviceworker",{timeout:30000});
  const id=await sw.evaluate(()=>chrome.runtime.id);
  await sw.evaluate(async origin=>{
   await chrome.storage.local.set({vaSettings:{mode:"api",batchContextTier:"32k",matchManualOutputBudget:false,apiOutputTokenLimit:4096,hideToolbarOnCompletion:false},progressiveAnnotation:true,requestLoggingEnabled:true,apiProfilesV1:{default:{id:"default",name:"Mock",provider:"custom",endpoint:origin+"/v1/chat/completions",model:"mock",keyStorageMode:"session",disableThinking:false}},activeApiProfileId:"default"});
   await chrome.storage.session.set({apiKeysByProfile:{default:"mock-secret-key"}});
  },origin);
  const page=await context.newPage();await page.goto(origin);
  async function start(){
   await page.locator("#va-host").waitFor({state:"attached"});
   await sw.evaluate(async url=>{
    const t=(await chrome.tabs.query({})).find(x=>x.url===url);
    if(!t)throw Error("Missing test tab");
    for(let i=0;i<50;i++){try{const r=await chrome.tabs.sendMessage(t.id,{action:"history"});if(r?.ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
    const r=await chrome.tabs.sendMessage(t.id,{action:"page"});if(!r?.ok)throw Error("Content script unavailable")
   },page.url());
  }
  await start();
  await page.locator("#first ruby rt").waitFor({state:"attached",timeout:15000});
  assert.equal(await page.locator("#first ruby rt").textContent(),"生員");
  assert.equal(await page.locator("#second ruby").count(),0,"second block must not be rendered before stream arrives");
  release();await page.locator("#second ruby rt").waitFor({state:"attached",timeout:15000});assert.equal(await page.locator("#second ruby rt").textContent(),"café");
  const deadline=Date.now()+10000;let log;
  while(Date.now()<deadline){log=await sw.evaluate(async()=>{const d=await chrome.storage.local.get("kraModelRequestFullIndexV2");const i=d.kraModelRequestFullIndexV2?.at(-1);if(i?.state!=="completed")return null;const k="kraModelRequestFullEntryV2:"+i.id;return (await chrome.storage.local.get(k))[k]});if(log)break;await new Promise(r=>setTimeout(r,100))}
  assert.ok(log,"completed request log");assert.equal(log.body.stream,true);assert.equal(log.response.parsed.items.length,2);assert.ok(!JSON.stringify(log).includes("mock-secret-key"));
  // Ensure the actual settings page's original log controls are enabled.
  const options=await context.newPage();await options.goto("chrome-extension://"+id+"/options.html");await options.locator("#requestLoggingEnabled").waitFor({state:"attached"});assert.equal(await options.locator("#requestLoggingEnabled").isEnabled(),true);assert.equal(await options.locator("#progressiveAnnotation").isEnabled(),true);
  mode="nonstream";await sw.evaluate(()=>chrome.storage.local.set({progressiveAnnotation:false}));await page.reload();await start();
  await page.locator("#first ruby rt").waitFor({state:"attached",timeout:15000});await page.locator("#second ruby rt").waitFor({state:"attached",timeout:15000});assert.equal(requests,2);
  console.log("Chromium extension: streamed DOM writeback before final event, nonstream writeback, real request log, enabled settings passed.");
 }finally{release();await context?.close();server.close();await fs.rm(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
