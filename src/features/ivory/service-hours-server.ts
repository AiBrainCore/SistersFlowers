import { boardStageWhere } from "@/lib/order-board";
import { suggestProductionDate } from "@/lib/order-production-plan";
import { prisma } from "@/lib/db";
import { defaultServiceHours, validServiceHours, estimateService, workMinutes, type ServiceHours } from "./service-hours";
import type { CheckoutItem } from "@/lib/orders";

export async function getIvoryServiceHours():Promise<ServiceHours> {
  const row=await prisma.ivoryServiceSettings.findUnique({where:{id:"danang"}});
  if (!row) return defaultServiceHours;
  if (!validServiceHours(row)) throw new Error("Invalid Ivory service schedule");
  const {enabled,opensAt,closesAt,simpleMinutes,mediumMinutes,complexMinutes,deliveryMinutes}=row;
  return {enabled,opensAt,closesAt,simpleMinutes,mediumMinutes,complexMinutes,deliveryMinutes};
}

/** Only confirmed work is counted; unpaid carts are not production orders.
 * Unknown products and custom compositions get the conservative complex duration. */
export async function estimateIvoryOrder(s:ServiceHours, now:Date, date:string, items:Pick<CheckoutItem,"slug"|"qty"|"size"|"kind">[], delivery:boolean) {
  const queue=await prisma.order.findMany({
    where:{branch:{city:{slug:"danang"}},OR:[boardStageWhere("waiting"),boardStageWhere("making")]},
    select:{createdAt:true,productionDate:true,deliveryDate:true,deliveryTime:true,items:{select:{slug:true,qty:true,size:true,kind:true}}}
  });
  const lines=queue.flatMap(o=>o.items);
  const slugs=[...new Set([...lines,...items].filter(l=>l.kind!=="addon").map(l=>l.slug))];
  const products=await prisma.product.findMany({where:{slug:{in:slugs}},select:{slug:true,productType:true}});
  const types=new Map(products.map(p=>[p.slug,p.productType]));
  const duration=(list:typeof items | typeof lines)=>list.reduce((sum,line)=>sum+workMinutes(s,{...line,productType:types.get(line.slug)}),0);
  return estimateService(s,now,date,duration(items),queue.map(order=>({day:suggestProductionDate(order),minutes:duration(order.items)})),delivery);
}
