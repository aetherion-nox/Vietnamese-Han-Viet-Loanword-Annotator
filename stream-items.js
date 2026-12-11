/* Incremental root items[] parser for the Vietnamese pure-LLM schema. */
(function(){
 function itemStream(onItem){
  let text="",pos=0,start=-1,depth=0,string=false,escape=false,array=false,closed=false;
  return delta=>{
   if(closed)return;text+=delta;if(text.length>16000000)throw Error("Response exceeds parser limit");
   if(!array){const prefix=/^\s*(?:\x60\x60\x60(?:json)?\s*)?\{\s*"items"\s*:\s*\[/i.exec(text);if(!prefix)return;pos=prefix[0].length;array=true}
   for(;pos<text.length;pos++){const ch=text[pos];
    if(string){if(escape)escape=false;else if(ch==="\\")escape=true;else if(ch==='"')string=false;continue}
    if(ch==='"'){string=true;continue}
    if(ch==="{"){if(depth===0)start=pos;depth++}
    else if(ch==="}"&&depth){depth--;if(!depth){let row;try{row=JSON.parse(text.slice(start,pos+1))}catch{}if(row&&typeof row.id==="string"&&Array.isArray(row.annotations))onItem(row)}}
    else if(ch==="]"&&!depth){closed=true;break}
   }
  }
 }
 globalThis.VAItemStream=itemStream;if(typeof module!=="undefined")module.exports=itemStream;
})();
