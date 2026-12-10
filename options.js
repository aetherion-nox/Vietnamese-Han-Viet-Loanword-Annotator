const $=id=>document.getElementById(id),element=$,R=KRA_PROVIDER_REGISTRY,catalog={providers:R.providers},providerInput=$("provider"),modelInput=$("model"),modelSelect=$("modelSelect"),send=async m=>{const r=await chrome.runtime.sendMessage(m);if(!r?.ok)throw Error(r?.error||"Extension unavailable");return r};
const translations={allDevelopers:"全部厂商",unknown:"未知",currentModel:"当前模型",customModel:"自定义模型",resultsLimited:"最多显示前 200 项，请按厂商或搜索缩小范围",chooseProvider:"请选择供应商"};
const t=k=>translations[k]||k;
const report=x=>$("status").textContent=x,bools=["experimental","markAll","languageGate","autoNew"],nums=["manualOutputTokenLimit","cacheLimit"],fields=["provider","endpoint","model","reasoning","routerMode","maxTokens"];
let directoryEntry=null,providerReference=null,routerDeveloperFilter=null,routerOptions=[],routerSelection="",routerModel="",verifiedRouterProviders=false,directorySeq=0,routerRevision=0,detailSeq=0,localDetail=null,publicRows=[];
function apiForm(){
 const a={};for(const k of fields)a[k]=$(k).value;
 a.saveKey=$("saveKey").checked;a.routerProvider=routerSelection;a.routerProviderModel=routerModel;
 // Ignore advanced parameters from hidden OpenRouter controls on other channels.
 a.routerAdvanced=a.provider==="openrouter"?R.advancedOptions(JSON.parse($("routerAdvanced").value.trim()||"{}")):{};
 return a;
}
function directoryForm(){return {provider:providerInput.value,endpoint:$("endpoint").value,model:modelInput.value}}
function credential(){return $("clearKey").checked?"":$("apiKey").value}
function renderDirectoryDetails(){
 const id=modelInput.value,p=providerInput.value,live=directoryEntry?.models.find(x=>x.id===id),fallback=R.get(p).models.find(x=>x.id===id);
 const c=localDetail?.id===id&&p==="ollama"?{...fallback,...live,...localDetail}:{...fallback,...live};
 const route=routerModel===id?routerOptions.find(x=>x.id===routerSelection):null;
 const params=$("routerMode").value==="only"&&route?.parameters?route.parameters:c.parameters;
 const hasReason=Array.isArray(params)?params.some(x=>["reasoning","reasoning_effort"].includes(x)):c.thinking&&c.thinking!=="none";
 const efforts=Array.isArray(c.efforts)&&c.efforts.length?c.efforts:R.efforts;
 for(const opt of $("reasoning").options)opt.disabled=opt.value==="off"?c.thinking==="required"||(p==="openrouter"&&!hasReason):opt.value!=="default"&&((p==="openrouter"&&!hasReason)||c.thinking==="none"||!efforts.includes(opt.value));
 if($("reasoning").selectedOptions[0]?.disabled)$("reasoning").value="default";
 $("directoryModelDetails").textContent=[c.developer,c.contextLength?"上下文："+Number(c.contextLength).toLocaleString()+" Token":"",c.thinking?"思考能力："+c.thinking:"",Array.isArray(params)?"支持参数："+params.join(", "):"",c.pricing?"价格（USD）："+JSON.stringify(c.pricing):""].filter(Boolean).join(" · ");
}
function syncProviderControls(){
 const router=providerInput.value==="openrouter";
 $("routerSettings").hidden=!router;$("routerProvidersRow").hidden=$("routerMode").value!=="only";$("endpoint").readOnly=router;
}
function directorySummary(d){return ({"public-api":"公开目录","service-api":"服务商目录","models.dev":"Models.dev","bundled-reference":"内置参考"}[d?.source]||d?.source||"目录")+" · "+(d?.models.length||0)+" 个模型"+(d?.updatedAt?" · "+new Date(d.updatedAt).toLocaleString():"")}
async function loadDirectory(refresh=false){
 const seq=++directorySeq,a=directoryForm();
 $("directoryStatus").textContent="正在加载模型目录…";
 try{const r=await send({type:"models",api:a,key:credential(),refresh});if(seq!==directorySeq)return;directoryEntry=r.directory;refreshModelChoices();$("directoryStatus").textContent=directorySummary(directoryEntry)+(r.warning?" · 刷新失败，保留缓存："+r.warning:"")}
 catch(e){if(seq!==directorySeq)return;refreshModelChoices();$("directoryStatus").textContent="获取目录失败："+e.message+"（可选自定义模型手动输入）"}
}
function resetRouterProviders(selection=""){
 routerRevision++;routerOptions=[];routerModel="";routerSelection=selection;verifiedRouterProviders=false;renderRouterProviders();$("routerStatus").textContent="";
}
async function refreshSelectedRouter(refresh=false){
 if(providerInput.value!=="openrouter"||$("routerMode").value!=="only")return;
 const a=directoryForm(),model=a.model.trim();if(!model){$("routerStatus").textContent="请先选择模型";return}
 const revision=++routerRevision;$("routerStatus").textContent="正在获取供应商…";
 try{
  const r=await send({type:"routerProviders",api:a,key:credential(),refresh});
  if(revision!==routerRevision||model!==modelInput.value.trim())return;
  routerOptions=r.providers||[];routerModel=model;verifiedRouterProviders=true;
  if(!routerOptions.some(x=>x.id===routerSelection))routerSelection="";
  renderRouterProviders();$("routerStatus").textContent=routerOptions.length+" 个可用供应商";renderDirectoryDetails();
 }catch(e){if(revision===routerRevision)$("routerStatus").textContent="供应商获取失败："+e.message}
}
async function loadDetail(){const seq=++detailSeq,a=directoryForm();if(a.provider!=="ollama"||!a.model)return;try{const r=await send({type:"modelDetail",api:a,key:credential()});if(seq===detailSeq&&modelInput.value===a.model){localDetail=r.detail;renderDirectoryDetails()}}catch{}}
function modelChanged(){const keep=routerModel===modelInput.value.trim()?routerSelection:"";resetRouterProviders(keep);localDetail=null;detailSeq++;renderDirectoryDetails();refreshSelectedRouter();if(providerInput.value==="ollama")loadDetail()}
async function handle(id,fn){$(id).disabled=true;try{await fn()}catch(e){report("错误："+e.message)}finally{$(id).disabled=false}}
(async()=>{
 providerInput.replaceChildren(...R.providers.map(p=>new Option(p.label,p.id)));
 const [{settings:s},{api,hasKey}]=await Promise.all([send({type:"settings"}),send({type:"getApi"})]);
 $("mode").value=s.mode;$("batchContextTier").value=s.batchContextTier;for(const k of bools)$(k).checked=s[k];for(const k of nums)$(k).value=s[k];for(const k of fields)$(k).value=api[k];
 $("saveKey").checked=api.saveKey;$("apiKey").placeholder=hasKey?"已保存（留空保留）":"API Key";
 $("routerAdvanced").value=Object.keys(api.routerAdvanced||{}).length?JSON.stringify(api.routerAdvanced):"";
 resetRouterProviders(api.routerProviderModel===api.model?api.routerProvider:"");
 providerInput.addEventListener("change",()=>{
  directorySeq++;directoryEntry=null;providerReference=null;routerDeveloperFilter=null;localDetail=null;detailSeq++;
  const provider=R.get(providerInput.value);$("endpoint").value=provider.endpoint;modelInput.value=provider.models[0]?.id||"";
  $("modelSearch").value="";$("routerSearch").value="";$("routerMode").value="balanced";$("routerAdvanced").value="";$("apiKey").value="";$("reasoning").value="default";
  resetRouterProviders();syncProviderControls();refreshModelChoices();loadDirectory();
 });
 modelSelect.addEventListener("change",()=>{
  if(modelSelect.value!=="custom")modelInput.value=modelSelect.value;
  $("customModelRow").hidden=modelSelect.value!=="custom";$("reasoning").value="default";modelChanged();
 });
 modelInput.addEventListener("input",renderDirectoryDetails);modelInput.addEventListener("change",modelChanged);
 $("routerDeveloper").addEventListener("change",event=>{routerDeveloperFilter=event.target.value;$("modelSearch").value="";refreshModelChoices()});
 $("modelSearch").addEventListener("input",()=>refreshModelChoices());
 $("routerMode").addEventListener("change",()=>{syncProviderControls();renderDirectoryDetails();refreshSelectedRouter()});
 $("routerProvider").addEventListener("change",event=>{routerSelection=event.target.value;renderDirectoryDetails()});
 $("routerSearch").addEventListener("input",renderRouterProviders);
 $("refreshRouterProviders").addEventListener("click",()=>handle("refreshRouterProviders",()=>refreshSelectedRouter(true)));
 $("endpoint").addEventListener("change",()=>{directoryEntry=null;refreshModelChoices();loadDirectory()});
 $("saveEngine").onclick=()=>handle("saveEngine",async()=>{const {settings}=await send({type:"settings"});settings.mode=$("mode").value;settings.batchContextTier=$("batchContextTier").value;for(const k of bools)settings[k]=$(k).checked;for(const k of nums)settings[k]=Number($(k).value);await send({type:"saveSettings",settings});report("已保存引擎设置")});
 $("saveApi").onclick=()=>handle("saveApi",async()=>{const a=apiForm();if(a.provider==="openrouter"&&a.routerMode==="only"&&(!routerSelection||routerModel!==a.model))throw Error("请选择当前模型的推理供应商");const r=await send({type:"saveApi",api:a,key:$("apiKey").value,clearKey:$("clearKey").checked});$("apiKey").value="";$("clearKey").checked=false;$("apiKey").placeholder=r.hasKey?"已保存（留空保留）":"API Key";$("endpoint").value=r.api.endpoint;report("已保存 API")});
 $("test").onclick=()=>handle("test",async()=>report("连接成功："+(await send({type:"testApi"})).output));
 $("refresh").onclick=()=>handle("refresh",()=>loadDirectory(true));
 $("publicModels").onclick=()=>handle("publicModels",async()=>{const r=await send({type:"publicModels"});report("公共参考目录已刷新："+r.count+" 个模型");await loadDirectory()});
 syncProviderControls();refreshModelChoices();await loadDirectory();await refreshSelectedRouter();if(api.provider==="ollama")loadDetail();
})().catch(e=>report(e.message));
