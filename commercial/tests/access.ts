import {strict as assert} from 'node:assert'
import {db,random,hash,digest} from '../api/db'
const origin='http://127.0.0.1:3000'
const prefix='test-'+random().slice(0,12),password=random()
async function call(cookie:string,body:object,status=201,source=origin){
 const response=await fetch('http://127.0.0.1:4010/api/workspace',{method:'POST',headers:{origin:source,cookie,'content-type':'application/json'},body:JSON.stringify(body)})
 const data=await response.json()
 assert.equal(response.status,status,JSON.stringify(data))
 return {data,cookie:response.headers.get('set-cookie')?.split(';')[0]||''}
}
async function main(){
 assert.equal(process.env.KX_TEST,'isolated','Use a disposable database')
 const encrypted=await hash(password)
 const [a,b]=await Promise.all(['a','b'].map(name=>db.tenant.create({data:{name:prefix+name,seats:3,expiresAt:new Date(Date.now()+86400000),users:{create:[{login:prefix+name,role:'OWNER',hash:encrypted},{login:prefix+name+'staff',role:'STAFF',hash:encrypted}]}}})))
 const read={type:'read'}
 const login=(suffix:string)=>call('',{type:'login',login:prefix+suffix,password})
 await call('',read,401)
 await call('',read,403,'https://invalid.example')
 const owner=await login('a'),staff=await login('astaff'),other=await login('b')
 assert.equal(owner.data.users.length,2)
 assert.equal(staff.data.users,undefined)
 assert.equal(staff.data.events,undefined)
 assert.equal(other.data.company,b.name)
 const scoped=await call(owner.cookie,{...read,tenantId:b.id})
 assert.equal(scoped.data.company,a.name)
 assert(!JSON.stringify(scoped.data).includes(prefix+'b'))
 assert(!JSON.stringify(scoped.data).includes(encrypted))
 await call(other.cookie,{type:'revoke',actor:prefix+'b',ref:owner.data.sessions[0].ref},400)
 const second=await login('a')
 await call(second.cookie,{type:'revoke',actor:prefix+'a',ref:owner.data.sessions[0].ref})
 await call(owner.cookie,read,401)
 await call(second.cookie,{type:'logout'})
 await call(second.cookie,read,401)
 await db.session.update({where:{id:digest(staff.cookie.split('=')[1])},data:{expiresAt:new Date(0)}})
 await call(staff.cookie,read,401)
 await db.tenant.update({where:{id:b.id},data:{expiresAt:new Date(0)}})
 await call(other.cookie,read,403)
 await assert.rejects(db.audit.deleteMany({where:{tenantId:a.id}}))
 console.log('PASS identity, tenant scope, sessions, origin, role projection, expiry and audit')
}
main().finally(()=>db.$disconnect())
