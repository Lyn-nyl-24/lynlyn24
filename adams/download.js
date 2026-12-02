export function download(name,contents,type) {
  const object=URL.createObjectURL(new Blob([contents],{type}));
  const link=document.createElement('a');
  link.href=object;link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(object),1500);
}

export function save(name,data) {
  download(name,JSON.stringify(data,null,2)+'\n','application/json');
}
