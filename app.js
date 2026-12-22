'use strict'
const $=id=>document.getElementById(id)
const click=(id,fn)=>$(id).onclick=fn
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
function illustration(){
  let seed=91, drawing=''
  function random(){seed=seed*16807%2147483647;return seed/2147483647}
  function limb(x,y,a,len,w,depth){
    const xx=x+Math.cos(a)*len,yy=y+Math.sin(a)*len
    drawing+='<path d="M'+x+' '+y+' Q'+(x+Math.cos(a+.13)*len*.48)+' '+(y+Math.sin(a+.13)*len*.48)+' '+xx+' '+yy+'" stroke-width="'+w+'"/>'
    if(depth>0){
      for(const dir of [-1,1])limb(xx,yy,a+dir*(.19+random()*.58),len*(.63+random()*.2),w*.69,depth-1)
    }else drawing+='<ellipse transform="translate('+xx+' '+yy+') rotate('+(a*180/Math.PI)+')" rx="5" ry="2" stroke="none" fill="#e6c288" opacity="'+(.4+random()*.6)+'"/>'
  }
  for(let i=0;i<5;i++)limb(300,448,-1.57+(i-2)*.12,84+i%2*14,5,8)
  for(let i=0;i<15;i++)limb(300,445,.18+i*.20,16,2,3)
  $('oak').innerHTML='<g fill="none" stroke="#dbbc82" stroke-linecap="round"><circle cx="300" cy="270" r="253" opacity=".32"/><circle cx="300" cy="270" r="244" opacity=".2"/>'+drawing+'</g>'
}
illustration()
let items=[],data=[],byId={},focus='1',scale=1,width,height,rootY,limit=4,sessionTimer
const viewport=$('viewport'), stage=$('stage'), modal=$('bio')
const api=async body=>fetch('/api/archive',{cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json','X-Archive':'1'},body:JSON.stringify(body)}:{})})
click('peek',()=>{const p=$('password');p.type=p.type==='password'?'text':'password';$('peek').textContent=p.type==='password'?'Show':'Hide'})
function lock(){
  clearInterval(sessionTimer)
  modal.close()
  items=[];data=[];byId={}
  for(const id of ['profile','household','stage','research','people','crumb','stats'])$(id).replaceChildren()
  $('archive').hidden=true;$('gate').hidden=false
  $('search').value='';$('password').value=''
}
async function unlock(body){
  try{
    const r=await api(body)
    if(!r.ok){
      if(!body&&r.status===401)return
      $('message').textContent=r.status===429?'Too many attempts. Try again in five minutes.':r.status===401?'That password didn’t match. Please try again.':'Archive unavailable. Please try again later.'
      return
    }
    const archive=await r.json();items=archive.stories;data=archive.people;byId=Object.fromEntries(data.map(p=>[p.id,p]))
    $('password').value='';$('message').textContent=''
    $('gate').hidden=true;$('archive').hidden=false
    $('stats').textContent=data.length+' people · '+Math.max(...data.map(p=>generation(p.id)))+' generations of ancestry'
    research();go('1')
    clearInterval(sessionTimer)
    sessionTimer=setInterval(async()=>{try{if((await api()).status===401)lock()}catch{}},60000)
  }catch{$('message').textContent='Unable to reach the archive. Please try again.'}
}
$('login').onsubmit=e=>{e.preventDefault();unlock({password:$('password').value})}
click('logout',async()=>{lock();try{if(!(await api({logout:true})).ok)throw Error()}catch{$('message').textContent='Sign-out could not be confirmed. Close this browser.'}})
window.addEventListener('pageshow',e=>{if(e.persisted){lock();unlock()}})
unlock()
function generation(i){return Number(i)>0?Math.floor(Math.log2(Number(i)))+1:0}
const label=i=>['Extended family','Starting point','Parents','Grandparents','Great-grandparents'][generation(i)]||'Generation '+generation(i)
const parents=i=>byId[i].parents
const children=i=>data.filter(p=>p.parents.includes(i)).map(p=>p.id)
const siblings=i=>data.filter(p=>p.id!==i&&p.parents.some(q=>parents(i).includes(q))).map(p=>p.id)
const partners=i=>[...new Set(children(i).flatMap(parents).filter(q=>q!==i))]
const relatives=i=>[...new Set([...parents(i),...children(i),...partners(i),...siblings(i)])]
function path(i){
  const queue=[['1']],seen=new Set()
  while(queue.length){
    const route=queue.shift(),last=route.at(-1)
    if(last===i)return route
    if(seen.has(last))continue
    seen.add(last)
    relatives(last).forEach(id=>queue.push([...route,id]))
  }
  return [i]
}
function tab(name){
  for(const [t,id] of [['tree','chart'],['list','people'],['family','household'],['source','research']]){
    $(id).hidden=t!==name;$(t+'Tab').setAttribute('aria-pressed',t===name)
  }
  if(name!=='list')$('search').value=''
}
function go(i,depth=4){
  modal.close();focus=i;limit=depth;tab('tree')
  $('crumb').innerHTML='<button data-go="1">Start</button> › '+esc(byId[i].name)+' <button id="all">'+(limit===4?'All generations':'Four levels')+'</button> <button id="oldest">Deepest branch ↗</button>'
  click('oldest',()=>profile(data.reduce((best,p)=>generation(p.id)>generation(best.id)?p:best).id))
  click('all',()=>go(focus,limit===4?100:4))
  let next=0,max=0,boxes='',edges=''
  function draw(id,level){
    const p=byId[id],x=26+level*265
    const up=level+1<limit?p.parents:[]
    const ys=up.map(pid=>draw(pid,level+1))
    const y=ys.length?(ys[0]+ys.at(-1))/2:72+next++*116
    max=Math.max(max,x)
    for(const v of ys){
      const uncertain=['8','9','5','549','275'].includes(id)||p.source==='Probable connection'||p.source==='Family tree app'
      edges+='<path class="'+(uncertain?'dotted':'')+'" d="M'+(x+211)+' '+y+' h27 V'+v+' h28"/>'
    }
    boxes+='<button data-id="'+id+'" class="person '+(level?'':'root')+'" style="left:'+x+'px;top:'+(y-47)+'px"><span class="tag">'+label(id)+(p.source==='Probable connection'?' · Probable':p.parents.length&&!up.length?' · More →':'')+'</span><span class="name">'+esc(p.name)+'</span><small>'+esc(p.dates||p.source)+'</small></button>'
    return y
  }
  rootY=draw(i,0)
  width=max+238;height=next*116+28
  stage.style.width=width+'px';stage.style.height=height+'px'
  stage.innerHTML='<svg aria-hidden="true" width="'+width+'" height="'+height+'">'+edges+'</svg>'+boxes
  zoom(Math.max(.78,Math.min(1,viewport.clientWidth/width,viewport.clientHeight/height)),true)
}
function zoom(z,initial=false){
  const v=viewport
  const cx=initial?0:(v.scrollLeft+v.clientWidth/2-stage.offsetLeft)/scale
  const cy=initial?rootY:(v.scrollTop+v.clientHeight/2-stage.offsetTop)/scale
  scale=Math.max(.05,Math.min(2,z))
  const w=Math.max(width*scale,v.clientWidth),h=Math.max(height*scale,v.clientHeight)
  $('space').style.width=w+'px';$('space').style.height=h+'px'
  stage.style.left=(w-width*scale)/2+'px';stage.style.top=(h-height*scale)/2+'px'
  stage.style.transform='scale('+scale+')'
  v.scrollLeft=cx*scale+stage.offsetLeft-v.clientWidth/2
  v.scrollTop=cy*scale+stage.offsetTop-v.clientHeight/2
}
click('plus',()=>zoom(scale*1.25));click('minus',()=>zoom(scale/1.25))
click('fit',()=>zoom(Math.min(1,viewport.clientWidth/width,viewport.clientHeight/height),true))
click('home',()=>go('1'));click('treeTab',()=>go(focus,limit))
click('sourceTab',()=>tab('source'))
let drag,block=false
viewport.onpointerdown=e=>{block=false;if(e.pointerType==='mouse'&&e.button===0)drag=[e.clientX,e.clientY,viewport.scrollLeft,viewport.scrollTop]}
viewport.onpointermove=e=>{
  if(!drag)return
  const dx=e.clientX-drag[0],dy=e.clientY-drag[1]
  if(Math.abs(dx)+Math.abs(dy)>4){block=true;viewport.setPointerCapture(e.pointerId);viewport.scrollLeft=drag[2]-dx;viewport.scrollTop=drag[3]-dy}
}
window.addEventListener('pointerup',()=>drag=null)
viewport.onpointercancel=()=>drag=null
function row(id){
  const p=byId[id]
  return '<button class="row" data-id="'+id+'"><span class="name">'+esc(p.name)+'</span><small>'+esc([p.alias,p.dates,p.source].filter(Boolean).join(' · '))+'</small></button>'
}
function list(){
  tab('list')
  const q=$('search').value.trim().toLowerCase()
  const people=data.filter(p=>[p.name,p.alias,p.note,p.dates,p.source].join(' ').toLowerCase().includes(q))
  let output=''
  for(const n of [...new Set(people.map(p=>generation(p.id)))].sort((a,b)=>(a||1.5)-(b||1.5))){
    const group=people.filter(p=>generation(p.id)===n)
    output+='<h3>'+label(group[0].id)+'</h3><div class="cards">'+group.map(p=>row(p.id)).join('')+'</div>'
  }
  $('people').innerHTML=output||'<p>No matching people. Try a surname or year.</p>'
}
click('familyTab',()=>{
  tab('family')
  const groups=[
    ['Paternal grandparents',['4','5']],
    ['Maternal grandparents',['6','7']],
    ['Parents',['2','3']],
    ['Mother’s siblings',siblings('3')],
    ['Siblings and partners',['1','ar','lu']],
    ['Next generation',children('ar')],
    ...siblings('3').filter(id=>children(id).length).map(id=>{
      const adults=[id,...partners(id)]
      return ['Cousins · '+adults.map(k=>byId[k].name).join(' & '),children(id),adults]
    })
  ]
  $('household').innerHTML=groups.filter(g=>g[1].length).map(([title,ids,adults])=>'<div><h3>'+esc(title)+'</h3>'+(adults?'<div class="cards">'+adults.map(row).join('')+'</div><p class="tag">Children</p>':'')+'<div class="cards">'+ids.map(row).join('')+'</div></div>').join('')
})
click('listTab',list);$('search').oninput=list
function profile(i){
  const p=byId[i]
  let html='<h2>'+esc(p.name)+'</h2><p>'+esc([p.alias,p.dates].filter(Boolean).join(' · '))+'</p><div class="tag">'+esc(p.source)+'</div><p>'+esc(p.note)+'</p>'
  for(const [n,link] of p.links.entries()){
    const url=new URL(link)
    if(url.protocol!=='https:')continue
    html+='<a target="_blank" rel="noopener noreferrer" href="'+esc(link)+'">'+(n+1)+' · '+esc(url.hostname.replace('www.',''))+' ↗</a>'
  }
  html+='<button class="primary" data-go="'+i+'">Center tree here <span>→</span></button>'
  const chain=path(i)
  if(chain.some(k=>byId[k].source==='Probable connection'))html+='<p><strong>Provisional branch.</strong> At least one connection along this path still requires confirmation.</p>'
  if(i!=='1')html+='<details '+(chain.length>6?'open':'')+'><summary>Family path · '+chain.length+' people</summary><ol>'+chain.map(id=>'<li><button data-id="'+id+'">'+esc(byId[id].name)+'</button>'+(byId[id].source==='Probable connection'?'<small>Provisional</small>':'')+'</li>').join('')+'</ol></details>'
  for(const [title,ids] of [['Parents',parents(i)],['Siblings',siblings(i)],['Co-parent',partners(i)],['Children',children(i)]]){
    if(ids.length)html+='<h3>'+title+'</h3>'+ids.map(row).join('')
  }
  $('profile').innerHTML=html
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
}
click('close',()=>modal.close())
document.addEventListener('click',e=>{
  if(block&&viewport.contains(e.target)&&e.detail)return
  const b=e.target.closest('button')
  if(b?.dataset.id)profile(b.dataset.id)
  if(b?.dataset.go)go(b.dataset.go)
})
function research(){
  $('research').innerHTML=items.map(([h,s,ids])=>'<article><h3>'+esc(h)+'</h3><p>'+esc(s)+'</p>'+ids.filter(id=>byId[id]).map(id=>'<button data-id="'+id+'">'+esc(byId[id].name)+'</button>').join('')+'</article>').join('')
}
