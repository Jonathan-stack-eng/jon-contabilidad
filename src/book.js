export const defaults=[
 ['1101','Caja','Activo'],['1102','Banco','Activo'],['1201','Cuentas por cobrar','Activo'],
 ['2101','Cuentas por pagar','Pasivo'],['3101','Capital','Patrimonio'],['4101','Ventas','Ingreso'],
 ['4102','Servicios','Ingreso'],['5101','Compras y materiales','Gasto'],['5102','Alquiler','Gasto'],['5103','Gastos operativos','Gasto']
]
export function newBook(name,email){
  return {owner:{name,email},accounts:defaults.map(([code,name,kind])=>({code,name,kind})),contacts:[],entries:[]}
}
export function check(value,message='Datos inválidos.',status=400){
  if(!value)throw Object.assign(Error(message),{status})
}
export function field(value,min=2,max=100){
  check(typeof value==='string'&&value.trim().length>=min&&value.trim().length<=max)
  return value.trim()
}
export function change(book,path,b){
  const {accounts,contacts,entries}=book
  if(path==='accounts'){
    check(typeof b.code==='string'&&/^[1-5]\d{3,7}$/.test(b.code),'Revisa el código de cuenta.')
    check(!accounts.some(a=>a.code===b.code),'La cuenta ya existe.',409)
    accounts.push({code:b.code,name:field(b.name),kind:['','Activo','Pasivo','Patrimonio','Ingreso','Gasto'][+b.code[0]]})
    accounts.sort((a,b)=>a.code.localeCompare(b.code))
  }else if(path==='contacts'){
    check(['Cliente','Proveedor'].includes(b.kind))
    const row={name:field(b.name),kind:b.kind,info:field(b.info??'',0,150)}
    if(b.id){
      const prior=contacts.find(c=>c.id===b.id)
      check(prior,'No se encontró el contacto.',404)
      Object.assign(prior,row)
    }else contacts.push({...row,id:crypto.randomUUID()})
    contacts.sort((a,b)=>a.name.localeCompare(b.name))
  }else{
    check(path==='entries','Ruta desconocida.',404)
    const {request,date}=b
    check(typeof request==='string'&&/^[a-f0-9-]{36}$/.test(request))
    if(entries.some(e=>e.request===request))return book
    check(typeof date==='string'&&/^20\d\d-\d\d-\d\d$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date,'Fecha inválida.')
    let {debit,credit,cents,contact,note}=b
    if(b.reversal!==undefined){
      const row=entries.find(e=>e.id===b.reversal)
      check(row&&!row.reversal&&date>=row.date&&!entries.some(e=>e.reversal===row.id),'No se puede revertir este asiento.',409)
      debit=row.credit;credit=row.debit;cents=row.cents;contact=row.contact;note='Reversión #'+row.id+' · '+row.note.slice(0,100)
    }
    check(debit!==credit&&[debit,credit].every(code=>accounts.some(a=>a.code===code)),'Selecciona dos cuentas diferentes.')
    check(Number.isSafeInteger(cents)&&cents>0&&cents<=9999999999,'Importe inválido.')
    check(!contact||contacts.some(c=>c.id===contact),'Contacto inválido.')
    entries.push({id:entries.length+1,request,date,debit,credit,cents,contact:contact||null,note:field(note,2,150),reversal:b.reversal??null})
    entries.sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id)
  }
  return book
}
export function sample(){
  const book=newBook('Taller Horizonte',null)
  for(const [name,kind] of [['Estudio Marea','Cliente'],['Papel y Tinta','Proveedor'],['Café Central','Cliente']])change(book,'contacts',{name,kind})
  const add=(days,note,debit,credit,cents,name)=>change(book,'entries',{request:crypto.randomUUID(),note,debit,credit,cents,contact:book.contacts.find(c=>c.name===name)?.id,date:new Date(Date.now()-18000000-days*86400000).toISOString().slice(0,10)})
  add(95,'Aporte inicial','1102','3101',400000)
  for(let i=3;i>=0;i--){
    add(i*30+3,'Diseño de identidad','1102','4102',243000-i*27000,'Estudio Marea')
    add(i*30+2,'Renta de oficina','5102','1102',62000)
    add(i*30+1,'Insumos a crédito','5101','2101',24850+i*1080,'Papel y Tinta')
    add(i*30,'Venta a crédito','1201','4101',157000-i*21000,'Café Central')
    add(i*30,'Cobro de factura','1102','1201',86000,'Café Central')
    add(i*30,'Abono a proveedor','2101','1102',18000,'Papel y Tinta')
  }
  return book
}
