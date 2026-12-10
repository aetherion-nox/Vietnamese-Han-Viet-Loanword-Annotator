const test=require("node:test"),assert=require("node:assert/strict");
const cache={};global.chrome={storage:{local:{get:async k=>({[k]:cache[k]}),set:async v=>Object.assign(cache,v)}}};
require("../vendor/model-catalog.js");require("../vendor/provider-registry.js");require("../vendor/provider-directory.js");require("../vendor/provider-config.js");
const R=global.KRA_PROVIDER_REGISTRY,D=global.KRA_PROVIDER_DIRECTORY;
test("OpenRouter public catalog discovers all supported text models without a key",async()=>{
 let headers;global.fetch=async(u,opts)=>{assert.equal(String(u),"https://openrouter.ai/api/v1/models");headers=opts.headers;return {ok:true,json:async()=>({data:[{id:"a/one",name:"One",context_length:128000,supported_parameters:["reasoning"]},{id:"b/two",name:"Two"},{id:"a/embed",architecture:{output_modalities:["embedding"]}},{id:"b/three",architecture:{input_modalities:["image"]}}]})}};
 const cfg={provider:"openrouter",endpoint:R.get("openrouter").endpoint,apiKey:"secret"};
 const result=await D.discover(cfg);assert.deepEqual(result.models.map(x=>x.id),["a/one","b/two"]);assert.equal(headers.Authorization,undefined);assert.equal(result.models[0].developer,"a");assert.equal(result.models[0].contextLength,128000);assert.equal(result.models[0].thinking,"supported");assert.equal((await D.load(cfg)).models.length,2);
});
test("endpoint selection uses model-bound provider slugs and supported parameters",async()=>{
 global.fetch=async u=>({ok:true,json:async()=>String(u).endsWith("/providers")?{data:[{name:"Host A",slug:"host-a"}]}:{data:{endpoints:[{provider_name:"Host A",supported_parameters:["reasoning_effort"]}]}}});
 const providers=await D.inferenceProviders("a/one","");assert.deepEqual(providers,[{id:"host-a",label:"Host A",parameters:["reasoning_effort"]}]);
 const body=R.adapt({provider:"openrouter",model:"a/one",routerMode:"only",routerProvider:"host-a",routerProviderModel:"a/one",routerProviderParameters:providers[0].parameters,modelCapability:{thinking:"supported"},disableThinking:false,reasoningEffort:"high"},{model:"a/one"},16384);assert.deepEqual(body.provider,{only:["host-a"],allow_fallbacks:false});assert.equal(body.reasoning_effort,"high");
 assert.throws(()=>R.routing({routerMode:"only",routerProvider:"host-a",routerProviderModel:"a/one",model:"b/two"}));
});
test("provider-native model discovery URLs",()=>{assert.equal(String(D.modelsUrl({provider:"gemini",endpoint:R.get("gemini").endpoint})),"https://generativelanguage.googleapis.com/v1beta/models");assert.equal(String(D.modelsUrl({provider:"ollama",endpoint:R.get("ollama").endpoint})),"http://127.0.0.1:11434/api/tags")});
