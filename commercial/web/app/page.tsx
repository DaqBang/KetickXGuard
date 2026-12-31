'use client'
import {useState,useEffect,useRef,ReactNode} from 'react'
import {LayoutDashboard,Users,History,Monitor,RefreshCw} from 'lucide-react'
import {Frame,Filter,brand,useDisplay} from './ui'
type Account={login:string,role:string,enabled:boolean}
type Workspace={login:string,role:string,company?:string,seats?:number,expires?:string,users?:Account[],sessions:{current:boolean,ref:string,created:string}[],events?:{actor:string,action:string,detail:string,createdAt:string}[]}
function date(s:string){return new Date(s).toLocaleString('en-MY',{timeZone:'Asia/Kuala_Lumpur',dateStyle:'medium',timeStyle:'short'})}
export default function Home(){
 const {t,controls}=useDisplay()
 const [data,set]=useState<Workspace>(),[page,select]=useState(0),[query,search]=useState(''),[error,fail]=useState(''),[busy,wait]=useState(false)
 const lock=useRef(false)
 async function send(type:string,values:Record<string,unknown>={}){
  if(lock.current)return false
  lock.current=true;wait(true);fail('')
  try{
   const r=await fetch('/api/workspace',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...values,type,actor:data?.login})})
   if(!r.ok){
    if(r.status===401||type==='read'){set(undefined);select(0);search('')}
    if(r.status===401&&type==='read')return false
    throw Error(r.status===429?t('Cuba lagi dalam lima minit.','Retry in five minutes.'):r.status===401?t('Semak log masuk anda.','Check your credentials.'):r.status===403?t('Akses ditolak. Semak lesen dan peranan.','Access denied. Check license and role.'):t('Semak butiran dan muat semula.','Check details and refresh.'))
   }
   const result=await r.json()
   if(type==='logout'||(data&&data.login!==result.login)){set(undefined);select(0);search('')}
   else set(result)
   return true
  }catch(e){fail(e instanceof Error?e.message:'Error');return false}
  finally{lock.current=false;wait(false)}
 }
 useEffect(()=>{void send('read')},[])
 const notice=error?<div className="notice" role="alert">{error}</div>:null
 const loginFields=<><label>{t('Nama pengguna','Username')}<input name="login" autoComplete="username" required minLength={3} maxLength={90}/></label><label>{t('Kata laluan','Password')}<input name="password" type="password" required minLength={12} maxLength={128} autoComplete="current-password"/></label></>
 if(!data)return <main className="auth box stack">{brand}{controls}<h1>{t('Log masuk','Sign in')}</h1>{notice}<form className="stack" onSubmit={e=>{e.preventDefault();void send('login',Object.fromEntries(new FormData(e.currentTarget)))}}>{loginFields}<button disabled={busy} className="primary">{t('Teruskan','Continue')}</button></form></main>
 const owner=data.role==='OWNER'
 const pages:[ReactNode,string][]=[[<LayoutDashboard/>,t('Ringkasan','Overview')],[<Monitor/>,t('Sesi','Sessions')]]
 if(owner)pages.push([<Users/>,t('Pasukan','Team')],[<History/>,t('Jejak audit','Audit trail')])
 const filter=<Filter t={t} value={query} change={search}/>
 const match=(text:string)=>text.toLowerCase().includes(query.trim().toLowerCase())
 const sessions=<section className="stack"><h2>{t('Sesi aktif','Active sessions')}</h2>{data.sessions.map(s=><div className="line" key={s.ref}>{date(s.created)}{s.current?<span className="chip">{t('Semasa','Current')}</span>:<button disabled={busy} onClick={()=>send('revoke',{ref:s.ref})}>{t('Tamatkan','Revoke')}</button>}</div>)}</section>
 return <Frame t={t} controls={controls} identity={data.login} pages={pages} index={page} select={i=>{select(i);search('');fail('')}} logout={()=>send('logout')}>
 <div className="stack">{notice}<div className="flex flex-wrap justify-between gap-3 items-center"><h2>{data.company||'KetickXGuard'}</h2><button disabled={busy} onClick={()=>send('read')}><RefreshCw/>{t('Muat semula','Refresh')}</button></div>
 {page===0&&<div className="columns"><section className="stack"><h2>{t('Akaun','Account')}</h2><div className="line">{t('Peranan','Role')}<span className="chip">{data.role}</span></div>{data.expires&&<div className="line">{t('Tamat lesen','License expiry')}{date(data.expires)}</div>}{owner&&<div className="line">{t('Pengguna aktif','Active users')}<b>{data.users?.filter(u=>u.enabled).length} / {data.seats}</b></div>}</section>{sessions}</div>}
 {page===1&&sessions}
 {owner&&page===2&&<section className="stack">{filter}{data.users?.filter(u=>match(u.login)).map(u=><div className="line" key={u.login}>{u.login}<span className="chip">{u.role}</span></div>)}</section>}
 {owner&&page===3&&<section className="stack">{filter}{data.events?.filter(e=>match(e.actor+e.action+e.detail)).map((e,i)=><div key={i} className="line"><div><b>{e.action}</b> · {e.actor}<p>{e.detail}</p></div><small>{date(e.createdAt)}</small></div>)}</section>}
 </div></Frame>
}
