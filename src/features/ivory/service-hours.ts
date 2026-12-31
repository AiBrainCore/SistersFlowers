import { addDaysYmd, ymdInSaigon } from "@/lib/saigon-date";
import type { Locale } from "@/i18n/config";

export const IVORY_ORDER_COOKIE = "sf_ivory_order";
export const IVORY_ORDER_QUERY = "ivory_order";
export type ServiceHours = {
  enabled: boolean;
  opensAt: string;
  closesAt: string;
  simpleMinutes: number;
  mediumMinutes: number;
  complexMinutes: number;
  deliveryMinutes: number;
};
export const defaultServiceHours: ServiceHours = {
  enabled: false, opensAt: "07:00", closesAt: "21:00",
  simpleMinutes: 45, mediumMinutes: 90, complexMinutes: 120, deliveryMinutes: 45,
};
export function minutesOf(time: string) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const [h, m] = time.split(":").map(Number);
  return h! * 60 + m!;
}
export function validServiceHours(s: ServiceHours) {
  const open = minutesOf(s.opensAt), close = minutesOf(s.closesAt);
  return open != null && close != null && open >= 0 && close > open &&
    [s.simpleMinutes,s.mediumMinutes,s.complexMinutes,s.deliveryMinutes].every(n => Number.isInteger(n) && n >= 15 && n <= 480) &&
    s.simpleMinutes <= s.mediumMinutes && s.mediumMinutes <= s.complexMinutes &&
    s.complexMinutes + s.deliveryMinutes <= close - open;
}
export function serviceSlots(s: ServiceHours) {
  const slots:string[]=[];
  for(let m=Math.ceil(minutesOf(s.opensAt)!/15)*15;m<=minutesOf(s.closesAt)!;m+=15)slots.push(String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0"));
  return slots;
}
export function localTime(ymd: string, time: string) { return new Date(ymd+"T"+time+":00+07:00"); }
export function serviceIsOpen(s: ServiceHours, now: Date) {
  const day=ymdInSaigon(now);
  return !s.enabled || (now >= localTime(day,s.opensAt) && now < localTime(day,s.closesAt));
}
export function nextOpening(s: ServiceHours, now: Date) {
  const today=ymdInSaigon(now);
  return localTime(now < localTime(today,s.opensAt) ? today : addDaysYmd(today,1),s.opensAt);
}
export function formatLocalTime(date: Date) {
  return new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Saigon",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(date);
}
type WorkLine = {qty:number;size?:string|null;productType?:string|null;kind?:string|null};
export function workMinutes(s:ServiceHours, line:WorkLine) {
  if (line.kind === "addon") return 0;
  const qty = Math.max(1, Math.ceil(line.qty || 1));
  const per = line.productType === "bouquet" && line.size === "sm" ? s.simpleMinutes :
    line.productType === "bouquet" && (line.size === "md" || line.size === "lg") ? s.mediumMinutes : s.complexMinutes;
  return qty * per;
}
/** Sequential conservative capacity; no claim of confirmed inventory or a delivery appointment. */
export function estimateService(s:ServiceHours, now:Date, day:string, work:number, queued:number | Array<{day:string|null;minutes:number}>, delivery:boolean) {
  let cursor=serviceIsOpen(s,now)?now:nextOpening(s,now);
  const firstDay=ymdInSaigon(cursor);
  const reservations=Array.isArray(queued)?queued:[{day,minutes:queued}];
  const buckets=new Map<string,number>();
  for(const reservation of reservations){
    const key=reservation.day && reservation.day>firstDay ? reservation.day:firstDay;
    buckets.set(key,(buckets.get(key)||0)+Math.max(0,reservation.minutes));
  }
  let backlog=0;
  const buffer=delivery?s.deliveryMinutes:0;
  const duration=Math.max(0,work)+buffer;
  // A composition too large for a single day must be quoted by a florist.
  if(duration>minutesOf(s.closesAt)!-minutesOf(s.opensAt)!)return null;
  for(let i=0;i<366;i++){
    const date=ymdInSaigon(cursor);
    const start=localTime(date,s.opensAt), close=localTime(date,s.closesAt);
    if(cursor<start)cursor=start;
    backlog+=buckets.get(date)||0;
    const available=Math.max(0,Math.floor((close.getTime()-cursor.getTime())/60000));
    const used=Math.min(backlog,available);
    backlog-=used;
    cursor=new Date(cursor.getTime()+used*60000);
    const arrival=new Date(Math.ceil((cursor.getTime()+duration*60000)/(15*60000))*15*60000);
    if(date>=day && backlog===0 && arrival<=close)return {earliest:arrival,productionDate:date};
    cursor=localTime(addDaysYmd(date,1),s.opensAt);
  }
  return null;
}

export const serviceCopy = {
  en:{outside:"Choose a time within working hours.",night:"Our florists are off duty. I’m here to help you order now.",staff:"I’ve noted your request. Our florist returns at {time}. I can still help you order now.",timing:"Choose your date and time at checkout. Preparation and delivery are included in the estimate; our florist confirms availability.",checkout:"Your preferred time includes estimated preparation, existing orders and delivery. Our florist confirms availability after your order.",required:"Please choose a delivery/pickup date and time.",later:"Please choose {date} at {time} or later. Our florist will confirm availability.",unavailable:"We couldn’t estimate production time. Please try again or contact a florist."},
  vi:{outside:"Vui lòng chọn giờ trong thời gian làm việc.",night:"Nhân viên đã hết giờ làm. Ivory vẫn có thể giúp bạn đặt hoa ngay.",staff:"Mình đã ghi nhận yêu cầu. Nhân viên trở lại lúc {time}. Mình vẫn có thể giúp bạn đặt hoa ngay.",timing:"Chọn ngày giờ khi đặt hàng. Thời gian dự kiến gồm làm hoa và giao hàng; nhân viên sẽ xác nhận khả năng phục vụ.",checkout:"Thời gian dự kiến gồm làm hoa, các đơn đang chờ và giao hàng. Nhân viên sẽ xác nhận sau khi bạn đặt hàng.",required:"Vui lòng chọn ngày và giờ nhận hoa.",later:"Vui lòng chọn từ {time} ngày {date} trở đi. Nhân viên sẽ xác nhận.",unavailable:"Chưa thể dự tính thời gian làm hoa. Vui lòng thử lại hoặc liên hệ nhân viên."},
  ru:{outside:"Выберите время в часы работы.",night:"Флористы сейчас не работают, но я помогу оформить заказ.",staff:"Я отметила вашу просьбу. Флорист вернётся в {time}. Я могу помочь оформить заказ сейчас.",timing:"Выберите дату и время при оформлении. Учтём изготовление и доставку; флорист подтвердит наличие.",checkout:"Расчётное время учитывает изготовление, очередь и доставку. Флорист подтвердит наличие после заказа.",required:"Выберите дату и время доставки или самовывоза.",later:"Выберите {date} в {time} или позже. Флорист подтвердит наличие.",unavailable:"Не удалось оценить время. Попробуйте снова или свяжитесь с флористом."},
  ko:{outside:"영업시간 내 시간을 선택하세요.",night:"플로리스트의 영업시간이 끝났어요. 지금도 주문을 도와드릴게요.",staff:"요청을 기록했어요. 플로리스트는 {time}에 돌아옵니다. 지금도 주문을 도와드릴게요.",timing:"결제 단계에서 날짜와 시간을 선택하세요. 제작과 배송을 고려하며 플로리스트가 확인합니다.",checkout:"예상 시간에는 제작, 대기 중인 주문과 배송이 포함됩니다. 주문 후 플로리스트가 확인합니다.",required:"배송 또는 픽업 날짜와 시간을 선택하세요.",later:"{date} {time} 이후를 선택하세요. 플로리스트가 확인합니다.",unavailable:"제작 시간을 계산하지 못했습니다. 다시 시도하거나 직원에게 문의하세요."},
  zh:{outside:"请选择营业时间内的时间。",night:"花艺师已下班，Ivory 仍可帮您现在下单。",staff:"已记录您的请求。花艺师将在 {time} 上班，我仍可帮您下单。",timing:"结账时选择日期和时间。预计时间包括制作和配送，花艺师会确认。",checkout:"预计时间包括制作、排队订单和配送。下单后由花艺师确认。",required:"请选择配送或自提日期与时间。",later:"请选择 {date} {time} 或之后的时间，花艺师会确认。",unavailable:"暂时无法估算制作时间，请重试或联系花艺师。"},
} satisfies Record<Locale,Record<string,string>>;

export function markIvoryOrderUrl(url:string) {
  const parsed=new URL(url,"https://sistersflowers.vn");
  if(parsed.origin!=="https://sistersflowers.vn")return url;
  parsed.searchParams.set(IVORY_ORDER_QUERY,"1");
  return url.startsWith("/")?parsed.pathname+parsed.search+parsed.hash:parsed.href;
}
