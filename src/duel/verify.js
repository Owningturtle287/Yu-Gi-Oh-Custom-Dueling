export async function digest(bytes){
  if(!globalThis.crypto?.subtle)throw Error('Secure storage verification requires HTTPS or localhost.');
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}
