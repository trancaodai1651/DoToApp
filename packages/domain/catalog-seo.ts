const normalize=(value:string)=>value.normalize('NFC').trim().replace(/\s+/g,' ');
const comparison=(value:string)=>normalize(value).toLocaleLowerCase('vi');

export function catalogSeo(title:string,description:string,keyword:string,attributes:string) {
  const name=normalize(title);
  const phrase=normalize(keyword);
  const facts=[...new Map(attributes.split(/\r?\n/).map(normalize).filter(Boolean)
    .map(fact=>[comparison(fact),fact])).values()].slice(0,8);
  let nextTitle=name;
  if (phrase&&!comparison(name).includes(comparison(phrase))) {
    const candidate=comparison(phrase).includes(comparison(name))?phrase:name+' – '+phrase;
    if (candidate.length<=120) nextTitle=candidate;
  }
  const old=description.normalize('NFC').trim();
  const additions=facts.filter(fact=>!comparison(old).includes(comparison(fact)));
  const notes=additions.length?'Thông tin sản phẩm\n'+additions.map(fact=>'• '+fact).join('\n'):'';
  const text=[old,notes].filter(Boolean).join('\n\n');
  return {title:nextTitle,description:text,tooLong:text.length>5000};
}
