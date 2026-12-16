export function validAccountName(value){return typeof value==='string'&&value.length>=3&&value.length<=20&&!/[\s\u0000-\u001f\u007f]/u.test(value);}
export function validAccountPassword(value){return typeof value==='string'&&value.length>=1&&value.length<=128&&!/[\u0000-\u001f\u007f]/u.test(value);}
