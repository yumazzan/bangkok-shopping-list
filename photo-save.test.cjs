const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/client/app.js','utf8');
const method=source.slice(source.indexOf('async function saveLightbox()'),source.indexOf('\nasync function ',source.indexOf('async function saveLightbox()')+1));
const fields={'lb-store':'watsons','lb-name':'Updated note','lb-price':'175','lb-note':'memo','lb-rating':'3'};
const nodes=Object.fromEntries(Object.entries(fields).map(([id,value])=>[id,{value}]));nodes['lb-save-btn']={};nodes['lb-cancel-btn']={};
const saved={id:'one',name:'Updated note',img:'photo',images:[]};let requests=0,renders=0,closed=0;
const ctx={document:{getElementById:id=>nodes[id]},items:[{id:'one',name:'Before'}],lbIsNew:false,lbItem:{id:'one',img:'photo',images:[]},lbWorkingImg:'photo',lbWorkingImages:[],username:'fixture',apiUrl:x=>x,fetch:async(url,opts)=>{requests++;const body=JSON.parse(opts.body);assert.equal(opts.method,'PUT');assert.ok(!('img'in body));assert.ok(!('images'in body));return {ok:true,json:async()=>saved}},closeLightbox:()=>closed++,render:()=>renders++,writeItemsCache:async()=>{},showToast:()=>{},loadItems:()=>{throw Error('Must not refetch all items')}};
vm.runInNewContext(method,ctx);
ctx.saveLightbox().then(()=>{assert.equal(requests,1);assert.equal(renders,1);assert.equal(closed,1);assert.equal(ctx.items[0].name,'Updated note');console.log('Photo save: one request, unchanged images omitted, local card updated')}).catch(e=>{console.error(e);process.exitCode=1});
