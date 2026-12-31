/** Pure Flower Rush engine. All prize rounds replay through server-owned state. */
export const RUSH_SIZE=6;
export const RUSH_SECONDS=30;
export const RUSH_ATTEMPTS=3;
export const RUSH_MAX_DISCOUNT=100000;
export const RUSH_FLOWERS=["🌹","🌷","🌻","🌸","🪻","🌼"] as const;
/** Higher thresholds make the top skill reward a genuine 30-second challenge. */
export const RUSH_TIERS=[{score:1600,percent:10},{score:1200,percent:8},{score:800,percent:6},{score:500,percent:4},{score:200,percent:2}] as const;
export type RushState={board:number[];seed:number;score:number;moves:number;combo:number};
function next(seed:number){return (Math.imul(seed,1664525)+1013904223)>>>0;}
function neighbor(a:number,b:number){return Math.abs(a-b)===RUSH_SIZE||(Math.abs(a-b)===1&&Math.floor(a/RUSH_SIZE)===Math.floor(b/RUSH_SIZE));}
export function rushPairs(board:number[]){const pairs:[number,number][]=[];for(let a=0;a<board.length;a++)for(const b of [a+1,a+RUSH_SIZE])if(b<board.length&&neighbor(a,b)&&board[a]===board[b])pairs.push([a,b]);return pairs;}
function ensurePair(board:number[],seed:number){if(!rushPairs(board).length){seed=next(seed);const a=seed%(RUSH_SIZE*(RUSH_SIZE-1));board[a+RUSH_SIZE]=board[a];}return seed;}
export function rushStart(seed:number):RushState{
  const board:number[]=[];for(let i=0;i<RUSH_SIZE*RUSH_SIZE;i++){seed=next(seed);board.push((seed>>>16)%RUSH_FLOWERS.length);}
  seed=ensurePair(board,seed);return {board,seed,score:0,moves:0,combo:0};
}
export function rushMove(state:RushState,a:number,b:number):RushState|null{
  if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0||a>=state.board.length||b>=state.board.length||!neighbor(a,b)||state.board[a]!==state.board[b])return null;
  const board=state.board.slice();let seed=state.seed;
  // Same flowers disappear; gravity drops the flowers above, then fresh blooms appear.
  for(const col of new Set([a%RUSH_SIZE,b%RUSH_SIZE])){
    const remain=Array.from({length:RUSH_SIZE},(_,r)=>r*RUSH_SIZE+col).filter(i=>i!==a&&i!==b).map(i=>board[i]);
    while(remain.length<RUSH_SIZE){seed=next(seed);remain.unshift((seed>>>16)%RUSH_FLOWERS.length);}
    remain.forEach((v,r)=>board[r*RUSH_SIZE+col]=v);
  }
  seed=ensurePair(board,seed);const combo=Math.min(state.combo+1,5);
  return {board,seed,score:state.score+40+10*(combo-1),moves:state.moves+1,combo};
}
export function rushPercent(score:number){return RUSH_TIERS.find(t=>score>=t.score)?.percent??0;}
export function rushRewardAmount(subtotal:number,percent:number){return Math.min(RUSH_MAX_DISCOUNT,Math.floor(Math.max(0,subtotal)*Math.min(10,Math.max(0,percent))/100));}

/** Validate an already quoted flower subtotal before recording redemption. */
export function rushDiscountMatches(originalSubtotal:number, discountedSubtotal:number,percent:number){
  return Number.isSafeInteger(originalSubtotal) && originalSubtotal>0 &&
    Number.isSafeInteger(discountedSubtotal) && discountedSubtotal>0 &&
    [2,4,6,8,10].includes(percent) &&
    rushRewardAmount(originalSubtotal,percent)>0 &&
    discountedSubtotal===originalSubtotal-rushRewardAmount(originalSubtotal,percent);
}

/** A test code is never a purchase offer. Status is re-evaluated at display time. */
export type RushVoucherStatus="practice"|"none"|"test"|"expired"|"redeemed"|"inactive"|"available";
export function rushVoucherStatus(round:{code:string|null;percent:number;live:boolean;active:boolean;redeemed:boolean;expiresAt:number|null},hasToken:boolean,now:number):RushVoucherStatus{
  if(!hasToken)return "practice";
  if(!round.code||round.percent<=0)return "none";
  if(!round.live)return "test";
  if(round.redeemed)return "redeemed";
  if(!round.expiresAt||now>=round.expiresAt)return "expired";
  return round.active?"available":"inactive";
}
