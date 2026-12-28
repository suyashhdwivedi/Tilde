const crypto=require('node:crypto');
const hash=body=>"'sha256-"+crypto.createHash('sha256').update(body.replace(/\r\n?/g,'\n')).digest('base64')+"'";
module.exports=(html,project,privacy='')=>{
  const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  if(scripts.length!==1)throw Error('Expected one inline script');
  const styles=[...(html+privacy).matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m=>hash(m[1]));
  return ["default-src 'none'","script-src "+hash(scripts[0][1]),"style-src "+styles.join(' '),
    "font-src data:","img-src data:","connect-src "+(project?project+"/auth/v1/ "+project+"/rest/v1/tilde_lessons "+project+"/rest/v1/rpc/tilde_privacy ":"")+"https://raw.githubusercontent.com/standardebooks/",
    "object-src 'none'","frame-ancestors 'none'","base-uri 'none'","form-action 'none'","worker-src 'none'"].join('; ');
};
