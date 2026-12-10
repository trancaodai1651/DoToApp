export const igam3Hosts=[
  {id:'backup',label:'Máy A',hostname:'dotoaicloud01'},
  {id:'master',label:'Máy B',hostname:'dotoaicloud02'},
] as const;

export type Igam3Id=typeof igam3Hosts[number]['id'];
