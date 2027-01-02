import { canonicalProductUrl, catalogImageKey } from "./purchase";

type Candidate = {href:string;slug:string;sku:string;imageUrl:string};
const MAX_BYTES=8*1024*1024;
const MAX_CANDIDATES=5;

async function sha(bytes:ArrayBuffer) {
  const digest=await crypto.subtle.digest("SHA-256",bytes);
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
}

/**
 * Browser-local exact byte matching against up to five recently displayed
 * catalog photos. The customer file is never transmitted. A resized screenshot,
 * re-encoded image, blocked CORS response or ambiguous image is NOT a match.
 * Every selected product is still revalidated by the server in the active city.
 */
export async function matchVisiblePhoto(file:File,cards:Candidate[]):Promise<string|undefined>{
  if(!crypto.subtle||!/^image\/(?:jpeg|png|webp|avif)$/.test(file.type)||!file.size||file.size>MAX_BYTES)return undefined;
  const actual=await sha(await file.arrayBuffer());
  const grouped=new Map<string,Candidate[]>();
  for(const card of cards){
    const key=catalogImageKey(card.imageUrl),product=canonicalProductUrl(card.href);
    if(!key||!product||product.slug!==card.slug)continue;
    if(grouped.has(key))grouped.get(key)!.push(card);
    else if(grouped.size<MAX_CANDIDATES)grouped.set(key,[card]);
  }
  const matches=await Promise.all(Array.from(grouped.values()).map(async variants=>{
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),4000);
    try{
      const url=variants[0]!.imageUrl;
      const response=await fetch(url,{credentials:"omit",redirect:"error",signal:controller.signal});
      if(!response.ok||Number(response.headers.get("content-length")||0)>MAX_BYTES)return [];
      const blob=await response.blob();
      if(blob.size!==file.size||blob.size>MAX_BYTES)return [];
      return await sha(await blob.arrayBuffer())===actual?variants:[];
    }catch{return []}
    finally{clearTimeout(timeout)}
  }));
  const products=new Map(matches.flat().map(c=>[c.slug,c]));
  if(products.size!==1)return undefined;
  const choice=products.values().next().value;
  if(!choice)return undefined;
  // Images are common to all sizes: never assume a size from matching pixels.
  const productUrl=new URL(choice.href,"https://sistersflowers.vn");
  productUrl.searchParams.delete("size");
  // A photo has no city. Revalidate the exact design in the active storefront city.
  productUrl.searchParams.delete("city");
  productUrl.searchParams.delete("store_code");
  return productUrl.href;
}
