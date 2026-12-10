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

export function assessCatalogSeo(input:{title:string;description:string;keyword:string;category?:string;brand?:string;images:number}) {
  const {title,description,keyword,category,brand,images}=input;
  const phrase=comparison(keyword);
  const wordCount=normalize(description).split(' ').filter(Boolean).length;
  const checks=[
    {weight:20,passed:normalize(title).length>=20&&normalize(title).length<=120,
      advice:'Viết tiêu đề rõ loại sản phẩm và đặc điểm chính, trong khoảng 20–120 ký tự.'},
    {weight:20,passed:Boolean(phrase)&&comparison(title).includes(phrase),
      advice:phrase?'Đưa cụm từ tìm kiếm chính vào tiêu đề nếu phù hợp.':'Nhập cụm từ người mua dùng để tìm sản phẩm.'},
    {weight:20,passed:wordCount>=30,advice:'Mô tả ít nhất 30 từ về công dụng, quy cách và thông số đã xác minh.'},
    {weight:10,passed:Boolean(phrase)&&comparison(description).includes(phrase),
      advice:'Dùng cụm từ chính tự nhiên trong mô tả nếu đúng với sản phẩm.'},
    {weight:10,passed:Boolean(category?.trim()),advice:'Điền hạng mục cụ thể theo loại sản phẩm.'},
    {weight:10,passed:images>=3,advice:'Thêm ít nhất ba góc ảnh để người mua thấy rõ sản phẩm và chi tiết.'},
    {weight:10,passed:!brand?.trim()||comparison(title).includes(comparison(brand)),
      advice:'Nếu được phép sử dụng thương hiệu, cân nhắc đưa tên thương hiệu vào tiêu đề.'},
  ];
  return {score:checks.reduce((score,check)=>score+(check.passed?check.weight:0),0),wordCount,
    suggestions:checks.filter(check=>!check.passed).map(check=>check.advice)};
}
