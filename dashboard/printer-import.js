// Parse UTF-8 CSV from Excel or a spreadsheet export. Keep credentials as strings.
export function parsePrinterCsv(text){
  const fields=['name','host','serial','code','model','group','camera','id']
  const source=text.replace(/^\uFEFF/,'')
  const header=source.split(/\r?\n/,1)[0]
  const delimiter=header.includes(';')&&!header.includes(',')?';':','
  const rows=[]
  let columns=[],value='',quoted=false,closed=false
  for(let i=0;i<source.length;i++){
    const char=source[i]
    if(quoted){
      if(char==='"'){
        if(source[i+1]==='"'){value+='"';i++}
        else{quoted=false;closed=true}
      }else value+=char
    }else if(char===delimiter||char==='\n'||char==='\r'){
      columns.push(value)
      value=''
      closed=false
      if(char!==delimiter){
        if(char==='\r'&&source[i+1]==='\n')i++
        rows.push(columns)
        columns=[]
      }
    }else if(char==='"'&&!value&&!closed)quoted=true
    else if(closed||char==='"')throw Error('INVALID_CSV')
    else value+=char
  }
  if(quoted)throw Error('INVALID_CSV')
  if(value||columns.length||closed)rows.push([...columns,value])
  const names=rows.shift()?.map(name=>name.trim().toLowerCase())||[]
  if(names.some(n=>!fields.includes(n))||new Set(names).size!==names.length||!names.includes('name')||!names.includes('host')){
    throw Error('INVALID_HEADER')
  }
  const records=[]
  for(const [index,row] of rows.entries()){
    const number=index+2
    if(!row.some(value=>value.trim()))continue
    if(row.length!==names.length){records.push({number,error:'INVALID_ROW'});continue}
    const record=Object.fromEntries(names.map((name,i)=>[name,name==='code'?row[i]:row[i].trim()]))
    const limits={name:120,host:15,serial:64,code:128,model:40,group:120,id:48,camera:5}
    if(Object.entries(record).some(([name,value])=>value.length>limits[name])){
      records.push({number,error:'INVALID_ROW'})
      continue
    }
    if(record.camera){
      const key=record.camera.toLowerCase()
      if(!['true','false','yes','no','1','0'].includes(key)){records.push({number,error:'INVALID_CAMERA'});continue}
      record.camera=['true','yes','1'].includes(key)
    }else delete record.camera
    records.push({number,...record})
  }
  if(!records.length||records.length>10000)throw Error('IMPORT_ROW_LIMIT')
  return records
}
