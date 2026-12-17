import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import worker from '../cloud/worker.js'
import {sample,change} from '../src/book.js'
import {report} from '../src/reports.js'

test('La demo no requiere conexión y no guarda datos entre sesiones',()=>{
  const a=sample()
  const result=report(a.accounts,a.entries)
  assert.equal(result.net,958120)
  change(a,'entries',{request:crypto.randomUUID(),date:'2026-12-14',reversal:1})
  assert.equal(a.entries.length,26)
  assert.equal(sample().entries.length,25)
})
test('Worker HTTPS con adaptador SQLite para las consultas D1',async t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  db.exec(readFileSync(new URL('../cloud/schema.sql',import.meta.url),'utf8'))
  const env={DB:{prepare:sql=>({bind:(...args)=>({
     first:()=>db.prepare(sql).get(...args),
     run:()=>({meta:db.prepare(sql).run(...args)})
  })})},JON_INVITE:crypto.randomUUID(),JON_PEPPER:crypto.randomUUID(),ACCESS_LIMIT:{limit:()=>({success:true})}}
  const call=async(path,body,token='',status=200,origin='https://localhost')=>{
    const req=new Request('https://shop.example/api/v1/'+path,{method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,headers:{'Content-Type':'application/json',Origin:origin,Authorization:'Bearer '+token}})
    const r=await worker.fetch(req,env,{waitUntil(){}})
    if (status < 300 && ['ledger','entries'].includes(path)) {
      assert.match(r.headers.get('Content-Type'), /^application\/json/)
      assert.equal(r.headers.get('Cache-Control'), 'no-store')
    }
    const data=await r.json()
    assert.equal(r.status,status,JSON.stringify(data.error))
    return data
  }
  await call('health',null,'',403,'https://invalid.example')
  const user={name:'Prueba',email:'demo@example.org',password:'1'.repeat(64)}
  await call('register',user,'',403)
  const a=await call('register',{...user,invite:env.JON_INVITE})
  const b=await call('login',user,'',200,'capacitor://localhost')
  const limits=[]
  env.ACCESS_LIMIT.limit=({key})=>{
    limits.push(key)
    return {success:!key.startsWith('account:')}
  }
  await call('login',user,'',429,'capacitor://localhost')
  assert.match(limits[1],/^account:[a-f0-9]{64}$/)
  assert.equal(limits.length,2)
  const row={request:crypto.randomUUID(),debit:'1102',credit:'4102',cents:2000,note:'Venta',date:'2026-12-14'}
  const created=await call('entries',row,a.token,201)
  await call('entries',row,b.token,201)
  const copy=await call('ledger',null,b.token)
  assert.deepEqual(copy,created)
  assert.equal(copy.entries.length,1)
  await call('entries',{request:crypto.randomUUID(),date:row.date,reversal:1},b.token,201)
  await call('logout',{},a.token)
  await call('ledger',null,a.token,401)
  const final=await call('ledger',null,b.token)
  assert.equal(report(final.accounts,final.entries).net,0)
})
